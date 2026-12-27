package com.varsql.web.app.database.service;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.StringUtils.EscapeType;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.util.VarsqlDateUtils;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.dataedit.TableDataEditException;
import com.varsql.core.db.dataedit.TableDataEditor;
import com.varsql.core.db.dataedit.TableEditResult;
import com.varsql.core.db.dataedit.TableRowEdit;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.web.common.service.CommonLogService;
import com.varsql.web.dto.db.DBMetadataRequestDTO;
import com.varsql.web.model.entity.sql.SqlStatisticsEntity;
import com.varsql.web.util.ConvertUtils;
import com.varsql.web.util.DatabaseUtils;
import com.varsql.web.util.SecurityUtil;

import lombok.RequiredArgsConstructor;

/**
 * 테이블 데이터 수정(작업 화면의 테이블 우클릭 > 데이터 수정).
 * 행을 가리키는 방법과 SQL 은 DB 별 처리기(TableDataEditor)가 정하고, 처리기는 DB 종류의 @MetaBeanConfig 로 고른다.
 * <ul>
 *   <li>모든 행이 반영된 뒤에만 commit 한다. 하나라도 실패하면 전체를 rollback 한다.</li>
 *   <li>한 행의 수정 / 추가 / 삭제가 정확히 1 건이 아니면(0 건, 2 건 이상) rollback 하고 그 행과 건수를 돌려준다.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class TableDataEditService {

	private final Logger logger = LoggerFactory.getLogger(TableDataEditService.class);

	/** 한 번에 반영하는 행 수 */
	public static final int MAX_ROWS = 500;

	/** 반영 실패 이유(body.item.reason) : 한 행의 처리가 정확히 1 건이 아님 */
	public static final String REASON_NOT_SINGLE_ROW = "NOT_SINGLE_ROW";

	private static final ObjectMapper MAPPER = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

	private final CommonLogService commonLogService;

	private TableDataEditor editor(DBMetadataRequestDTO param) {
		// DB 별 처리기(@MetaBeanConfig.tableDataEditorBean). 등록하지 않은 DB 는 기본 설정으로 동작한다
		return MetaControlFactory.getDbInstanceFactory(DBVenderType.getDBType(param.getDbType())).getTableDataEditor();
	}

	/**
	 * 수정 정보(행을 가리키는 방법, 컬럼, 조회 SQL). 결과 : body.item
	 */
	public ResponseResult<?> info(DBMetadataRequestDTO param) {
		Connection conn = null;
		try {
			conn = ConnectionFactory.getInstance().getConnection(param.getVconnid());
			return ResponseResult.item(editor(param).editInfo(conn, param.getSchema(), param.getObjectName()));
		} catch (Throwable e) {
			logger.warn("table data edit info error. table : {}, message : {}", param.getObjectName(), e.getMessage());
			return fail(e, null);
		} finally {
			if (conn != null) JdbcUtils.close(conn);
		}
	}

	/**
	 * 바뀐 행 반영. rows : [{action : UPDATE(기본) / INSERT / DELETE, rowId, original:{컬럼:값}, values:{컬럼:새 값}}] (JSON 문자열)
	 * 성공 : body.item(updated, inserted, deleted : 반영한 행 수). 실패 : header.resultCode / resultMessage, 한 건이 아니어서 되돌린 경우 body.item(reason, rowIndex, affected)
	 */
	public ResponseResult<?> apply(DBMetadataRequestDTO param, String rowsJson) {
		List<TableRowEdit> rows;
		try {
			rows = MAPPER.readValue(rowsJson == null ? "[]" : rowsJson, new TypeReference<List<TableRowEdit>>() {});
		} catch (Exception e) {
			return fail(new SQLException("invalid rows : " + e.getMessage()), null);
		}
		if (rows.isEmpty()) {
			return fail(new SQLException("no changed rows"), null);
		}
		// 읽기 전용 DB 는 데이터를 고칠 수 없다
		if (DatabaseUtils.isOnlySelect(param.getVconnid())) {
			return fail(new SQLException(DatabaseUtils.READ_ONLY_MESSAGE), null);
		}
		if (rows.size() > MAX_ROWS) {
			return fail(new SQLException(String.format("too many rows : %d (max %d)", rows.size(), MAX_ROWS)), null);
		}

		long start = System.currentTimeMillis();
		Connection conn = null;
		try {
			conn = ConnectionFactory.getInstance().getConnection(param.getVconnid());
			conn.setAutoCommit(false);

			TableEditResult result = editor(param).applyEdits(conn, param.getSchema(), param.getObjectName(), rows);

			// 모든 행이 끝난 뒤에만 반영한다
			conn.commit();
			writeLog(param, start, result);

			Map<String, Object> item = new LinkedHashMap<>();
			item.put("updated", result.getUpdated());
			item.put("inserted", result.getInserted());
			item.put("deleted", result.getDeleted());
			return ResponseResult.item(item);
		} catch (Throwable e) {
			rollback(conn);
			logger.warn("table data edit apply error. table : {}, message : {}", param.getObjectName(), e.getMessage());

			if (e instanceof TableDataEditException) {
				TableDataEditException editException = (TableDataEditException) e;
				Map<String, Object> item = new LinkedHashMap<>();
				item.put("reason", REASON_NOT_SINGLE_ROW);
				item.put("rowIndex", editException.getRowIndex());
				item.put("affected", editException.getAffected());
				return fail(e, item);
			}
			return fail(e, null);
		} finally {
			try {
				if (conn != null && !conn.isClosed()) conn.setAutoCommit(true);
			} catch (SQLException e) {
				logger.warn("table data edit cleanup error : {}", e.getMessage());
			} finally {
				if (conn != null) JdbcUtils.close(conn);
			}
		}
	}

	private void rollback(Connection conn) {
		try {
			if (conn != null && !conn.isClosed()) conn.rollback();
		} catch (SQLException e) {
			logger.warn("table data edit rollback error : {}", e.getMessage());
		}
	}

	private ResponseResult<?> fail(Throwable e, Object item) {
		VarsqlAppCode resultCode = e instanceof ConnectionFactoryException ? VarsqlAppCode.EC_DB_POOL : VarsqlAppCode.EC_SQL;
		String message = e instanceof SQLException && !(e instanceof TableDataEditException) && ((SQLException) e).getSQLState() != null
			? String.format("error code :%s ;\nsql state : %s ;\nmessage : %s", ((SQLException) e).getErrorCode(), ((SQLException) e).getSQLState(), e.getMessage())
			: String.valueOf(e.getMessage());
		return ResponseResult.of(ResponseHeader.builder().resultCode(resultCode).resultMessage(StringUtils.escape(message, EscapeType.html)).build(), ItemResponse.of(item));
	}

	/** SQL 실행 통계에 남긴다(편집기에서 실행한 UPDATE 와 같게). 실패해도 반영 결과는 바꾸지 않는다 */
	private void writeLog(DBMetadataRequestDTO param, long start, TableEditResult result) {
		try {
			long end = System.currentTimeMillis();
			String[] mmddHH = VarsqlDateUtils.format("MM-dd-HH", start).split("-");
			commonLogService.sqlLogInsert(List.of(SqlStatisticsEntity.builder()
				.vconnid(param.getVconnid())
				.viewid(SecurityUtil.userViewId())
				.startTime(ConvertUtils.longToLocalDateTime(start))
				.endTime(ConvertUtils.longToLocalDateTime(end))
				.delayTime((int) ((end - start) / 1000))
				.sMm(Integer.valueOf(mmddHH[0]))
				.sDd(Integer.valueOf(mmddHH[1]))
				.sHh(Integer.valueOf(mmddHH[2]))
				.resultCount(result.getTotal())
				// 한 가지 일만 했으면 그 종류로, 섞여 있으면 UPDATE 로 남긴다
				.commandType(result.getInserted() == result.getTotal() ? "INSERT" : result.getDeleted() == result.getTotal() ? "DELETE" : "UPDATE")
				.build()));
		} catch (Exception e) {
			logger.warn("table data edit log error : {}", e.getMessage());
		}
	}
}
