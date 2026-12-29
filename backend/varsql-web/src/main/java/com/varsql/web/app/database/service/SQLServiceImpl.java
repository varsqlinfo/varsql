package com.varsql.web.app.database.service;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.core.type.TypeReference;
import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.code.VarsqlFileType;
import com.varsql.core.common.constants.ColumnJavaType;
import com.varsql.core.common.constants.SqlDataConstants;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.common.util.GridUtils;
import com.varsql.core.common.util.VarsqlDateUtils;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.data.writer.SQLWriter;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.exception.ResultSetConvertException;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.core.sql.beans.ExportColumnInfo;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.executor.SelectExecutor;
import com.varsql.core.sql.executor.handler.SelectExecutorHandler;
import com.varsql.core.sql.executor.handler.SelectInfo;
import com.varsql.core.sql.format.VarsqlFormatterUtil;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.web.common.service.CommonLogService;
import com.varsql.web.constants.HttpSessionConstants;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.constants.VarsqlURLInfo;
import com.varsql.web.dto.db.SqlExecuteDTO;
import com.varsql.web.dto.sql.SqlGridDownloadInfo;
import com.varsql.web.dto.sql.SqlLogInfoDTO;
import com.varsql.web.exception.DataDownloadException;
import com.varsql.web.exception.VarsqlAppException;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.model.entity.sql.SqlHistoryEntity;
import com.varsql.web.model.entity.sql.SqlStatisticsEntity;
import com.varsql.web.repository.app.FileInfoEntityRepository;
import com.varsql.web.util.ConvertUtils;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.DatabaseUtils;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.DataMap;
import com.daracl.common.app.beans.ResponseResult;
import com.varsql.core.task.sql.SQLTask;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.excel.ExcelCellMetaInfo;
import com.daracl.common.io.writer.AbstractWriter;
import com.daracl.common.io.writer.CSVWriter;
import com.daracl.common.io.writer.ExcelWriter;
import com.daracl.common.io.writer.JSONWriter;
import com.daracl.common.io.writer.WriteMetadataInfo;
import com.daracl.common.io.writer.XMLWriter;
import com.daracl.common.report.ExcelConstants;
import com.daracl.common.utils.DateUtils;
import com.daracl.common.utils.FileUtils;
import com.daracl.common.utils.HttpUtils;
import com.daracl.common.utils.IOUtils;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.StringUtils.EscapeType;
import com.daracl.common.utils.DaraclUtils;

import lombok.RequiredArgsConstructor;

/**
 *
 * @FileName  : SQLServiceImpl.java
 * @Date      : 2014. 8. 18.
 * @작성자      : ytkim
 * @변경이력 :
 * @프로그램 설명 :
 */
@Service
@RequiredArgsConstructor
public class SQLServiceImpl{
	private final Logger logger = LoggerFactory.getLogger(SQLServiceImpl.class);

	private final CommonLogService commonLogService;
	
	private final FileInfoEntityRepository fileInfoEntityRepository;
	
	/**
	 *
	 * @Method Name  : sqlFormat
	 * @Method 설명 : sql 포멧 맞추기
	 * @작성자   : ytkim
	 * @작성일   : 2015. 4. 6.
	 * @변경이력  :
	 * @param sqlExecuteInfo
	 * @return
	 * @throws Exception
	 */
	public ResponseResult sqlFormat(SqlExecuteDTO sqlExecuteInfo) throws Exception {
		ResponseResult result =ResponseResult.ok();

		DBVenderType dbType = DBVenderType.getDBType(sqlExecuteInfo.getDatabaseInfo().getType());

		if("varsql".equals(sqlExecuteInfo.getCustom().get("formatType"))){
			// varsql 자체 포맷터(키워드 줄바꿈). 기본은 daracl-sql-formatter
			result = ResponseResult.item(new com.varsql.core.sql.format.VarsqlFormatterImpl().execute(sqlExecuteInfo.getSql()) + com.varsql.core.common.constants.BlankConstants.NEW_LINE);
		}else{
			result = ResponseResult.item(VarsqlFormatterUtil.format(sqlExecuteInfo.getSql(),dbType, com.varsql.core.sql.format.VarsqlFormatOption.of(sqlExecuteInfo.getCustom())));
		}

		return result;

	}
	
	/**
	 * sql 실행
	 * @param sqlExecuteInfo
	 * @param ip
	 * @return
	 * @throws Exception
	 */
	@SuppressWarnings({ "unchecked" })
	public ResponseResult sqlExecute(SqlExecuteDTO sqlExecuteInfo, String ip) throws Exception {

		ResponseResult result = ResponseResult.ok();

		// 다른 사용자가 실행 중인 요청 ID 로는 실행하지 않는다(남의 실행에 섞이거나 그 실행 정보를 지우지 않게 한다)
		if(SqlExecuteManager.getInstance().isRunningByOther(sqlExecuteInfo.getRequid$$(), sqlExecuteInfo.getOwner())) {
			return VarsqlUtils.failResult(VarsqlAppCode.EC_SQL_EXECUTOR, "sql.execute.job.duplicate", "The request is already running.");
		}

		DatabaseInfo dbinfo = sqlExecuteInfo.getDatabaseInfo();

		ResponseResult<ListResponse<SqlSource>> parseInfo=SqlSourceBuilder.parseResponseResult(sqlExecuteInfo.getSql(), sqlExecuteInfo.getSqlParam(), DBVenderType.getDBType( dbinfo.getType() ));

		// 동적 SQL 파라미터 값이 없으면 실행하지 않고 오류(누락 파라미터 정보 body.metadata)를 돌려준다(varhub 와 같음)
		if(com.varsql.core.common.code.VarsqlAppCode.EC_SQL_MISSING_PARAMETER.equals(parseInfo.getHeader().getResultCode())) {
			return ResponseResult.of(com.daracl.common.app.beans.api.ResponseHeader.builder().resultCode(parseInfo.getHeader().getResultCode()).resultMessage(parseInfo.getHeader().getResultMessage()).build(),
					com.daracl.common.app.beans.api.ItemResponse.of(sqlExecuteInfo.getSql(), parseInfo.getBody().getMetadata()));
		}

		List<SqlSource> sqlList = parseInfo.getBody().getList();

		// 읽기 전용 DB 는 SELECT 만 실행한다. 하나라도 다른 문장이 있으면 아무것도 실행하지 않는다
		if(sqlList != null && DatabaseUtils.isOnlySelect(dbinfo.getVconnid())) {
			for (int i = 0; i < sqlList.size(); i++) {
				SqlSource source = sqlList.get(i);
				if(source.getCommand() == null || !source.getCommand().isSelectCommand()) {
					return ResponseResult.of(ResponseHeader.builder().resultCode(VarsqlAppCode.EC_SQL)
							.resultMessage(DatabaseUtils.READ_ONLY_MESSAGE + (source.getCommand() == null ? "" : " [" + source.getCommand().name() + "]")).build(),
							ItemResponse.of(source, Map.of(SQLTask.ERROR_LINE_KEY, i)));
				}
			}
		}

		int limit = sqlExecuteInfo.getLimit();
		limit = limit <= 0 ? SqlDataConstants.DEFAULT_LIMIT_ROW_COUNT : limit;

		if(!SecurityUtil.isAdmin()) {
			sqlExecuteInfo.setLimit(limit > dbinfo.getMaxSelectCount() ? dbinfo.getMaxSelectCount() : limit);
		}

		ArrayList<SqlSourceResultVO> reLst = new ArrayList<SqlSourceResultVO>();

		Connection conn = null;
		SqlSourceResultVO ssrv =null;
		
		String vconnid = sqlExecuteInfo.getDatabaseInfo().getVconnid(); 

		long stddt = System.currentTimeMillis();
		String[] mmddHH = VarsqlDateUtils.format("MM-dd-HH", stddt).split("-");

		SqlLogInfoDTO sqlLogInfo= new SqlLogInfoDTO();
		sqlLogInfo.setVconnid(vconnid);
		sqlLogInfo.setViewid(SecurityUtil.userViewId());
		sqlLogInfo.setStartTime(stddt);

		sqlLogInfo.setSMm(Integer.valueOf(mmddHH[0]));
		sqlLogInfo.setSDd(Integer.valueOf(mmddHH[1]));
		sqlLogInfo.setSHh(Integer.valueOf(mmddHH[2]));

		sqlLogInfo.setUsrIp(ip);
		sqlExecuteInfo.setIp(ip);

		SqlSource tmpSqlSource =null;
		int sqldx =0,sqlSize = sqlList.size();

		String errorMsg = "";
		try {
			conn = ConnectionFactory.getInstance().getConnection(vconnid);
			
			conn.setAutoCommit(false);

			List<SqlStatisticsEntity> allSqlStatistics = new LinkedList<SqlStatisticsEntity>();
			for (sqldx =0;sqldx <sqlSize; sqldx++) {
				tmpSqlSource = sqlList.get(sqldx);

				ssrv = new SqlSourceResultVO();
				reLst.add(ssrv);
				tmpSqlSource.setResult(ssrv);
				ssrv.setStarttime(System.currentTimeMillis());

				ssrv = SQLUtils.sqlExecute(sqlExecuteInfo, conn, tmpSqlSource, true);

				ssrv.setEndtime(System.currentTimeMillis());
				ssrv.setDelay((ssrv.getEndtime()- ssrv.getStarttime())/1000);
				ssrv.setResultMessage((ssrv.getDelay())+" SECOND : "+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));

				sqlLogInfo.setStartTime(ssrv.getStarttime());
				sqlLogInfo.setCommandType(tmpSqlSource.getCommand().getCommandName());
				sqlLogInfo.setEndTime(ssrv.getEndtime());

				allSqlStatistics.add(SqlStatisticsEntity.builder()
					.vconnid(sqlLogInfo.getVconnid())
					.viewid(sqlLogInfo.getViewid())
					.startTime(ConvertUtils.longToLocalDateTime(sqlLogInfo.getStartTime()))
					.endTime(ConvertUtils.longToLocalDateTime(sqlLogInfo.getEndTime()))
					.delayTime(sqlLogInfo.getDelayTime())
					.sMm(sqlLogInfo.getSMm())
					.sDd(sqlLogInfo.getSDd())
					.sHh(sqlLogInfo.getSHh())
					.resultCount(sqlLogInfo.getResultCount())
					.commandType(sqlLogInfo.getCommandType())
					.build());

				if(SqlDataConstants.VIEWTYPE.GRID.val().equals(ssrv.getViewType())) {
					break;
				}
			}
			
			try {
				commonLogService.sqlLogInsert(allSqlStatistics);
			}catch(Exception e) {
				logger.warn("sql log insert error : {}", e.getMessage());
			}
			
			result = ResponseResult.list(reLst);
			conn.commit();
		} catch (Throwable e ) {
			
			if (conn != null && !conn.isClosed()) conn.rollback(); 

			errorMsg = e.getMessage();

			VarsqlAppCode resultCode;
			String resultMessage = null;
			if(e instanceof ResultSetConvertException){
				resultCode = VarsqlAppCode.EC_SQL_RESULT_CONVERT;
				ssrv= ((ResultSetConvertException)e).getSsrv();

				if(ssrv == null) {	// 기존 코드는 != null 비교라 null 일 때 NPE 가 났다(core SQLTask 와 같이 수정)
					ssrv= new SqlSourceResultVO();
				}
				ssrv.setViewType(SqlDataConstants.VIEWTYPE.GRID.val());
				// 결과 값을 바꾸다 난 오류도 원인을 화면에 보여 준다(메시지 없이 실패로만 나왔다)
				resultMessage = StringUtils.escape(StringUtils.isBlank(ssrv.getResultMessage()) ? errorMsg : ssrv.getResultMessage(), EscapeType.html);
			}else {
				boolean ssrvNullFlag = false;
				if(ssrv==null) {
					ssrvNullFlag = true;
					ssrv = new SqlSourceResultVO();
				}

				ssrv.setEndtime(System.currentTimeMillis());
				String parseMessage = parseInfo.getHeader().getResultMessage();
				String tmpMsg = (parseMessage == null || "".equals(parseMessage) ?"" :StringUtils.escape(parseMessage, EscapeType.html)+"<br/>");

				if(e instanceof ConnectionFactoryException) {
					if(((ConnectionFactoryException)e).getErrorCode() == VarsqlAppCode.EC_DB_POOL_CLOSE) {
						resultCode = VarsqlAppCode.EC_DB_POOL_CLOSE;
					}else {
						resultCode = VarsqlAppCode.EC_DB_POOL;
					}
				}else {
					resultCode = VarsqlAppCode.EC_SQL;
				}

				resultMessage = ssrvNullFlag ? errorMsg : tmpMsg+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html);
			}

			// status 는 기본값(200)으로 두고 결과는 resultCode 로 구분한다. body.item 은 오류 sql, body.metadata.errorLine 은 오류 위치
			result = ResponseResult.of(ResponseHeader.builder().resultCode(resultCode).resultMessage(resultMessage).build(),
					ItemResponse.of(tmpSqlSource==null?sqlList.get(0):tmpSqlSource, Map.of(SQLTask.ERROR_LINE_KEY, sqldx)));

			LoggerFactory.getLogger("sqlErrorLog").error("sqlData errorLine : {}", sqldx,e);

		}finally{
			if (conn != null && !conn.isClosed()) {
				conn.setAutoCommit(true);
				JdbcUtils.close(conn);
			}
			
			// request 실행 취소 정보 제거
			if(!StringUtils.isBlank(sqlExecuteInfo.getRequid$$())) {
				SqlExecuteManager.getInstance().removeStatementInfoOf(sqlExecuteInfo.getRequid$$(), sqlExecuteInfo.getOwner());
			}
		}

		long enddt = System.currentTimeMillis();

		try {
			commonLogService.saveSqlHistory(SqlHistoryEntity.builder()
				.vconnid(sqlLogInfo.getVconnid())
				.viewid(sqlLogInfo.getViewid())
				.startTime(ConvertUtils.longToTimestamp(stddt))
				.endTime(ConvertUtils.longToTimestamp(enddt))
				.delayTime((int) ((enddt- stddt)/1000))
				.logSql(sqlExecuteInfo.getSql())
				.usrIp(sqlLogInfo.getUsrIp())
				.errorLog(errorMsg)
				.build());
		}catch(Exception e) {
			logger.warn("save history error : {}", e.getMessage());
		}

		return  result;
	}

	/** DB 접속마다 동시에 구할 수 있는 실행계획 수. 계획이 커넥션 풀을 차지해 SQL 실행이 밀리지 않게 한다 */
	private static final int EXPLAIN_CONCURRENCY = 2;
	/** 한 번에 계획을 구하는 문장 수 */
	private static final int EXPLAIN_MAX_STATEMENTS = 20;
	/** 돌려주는 계획 글 길이 */
	private static final int EXPLAIN_MAX_TEXT = 500_000;
	private static final java.util.concurrent.ConcurrentHashMap<String, java.util.concurrent.Semaphore> EXPLAIN_PERMITS = new java.util.concurrent.ConcurrentHashMap<>();

	/**
	 * 실행계획. 문장마다 DB 별 제공자(ExecutionPlan)로 계획을 구한다.
	 * 다른 작업에 영향을 주지 않게: 접속마다 동시 실행 수 제한, 문장마다 시간 제한(ExecutionPlan 구현), 문장 수 / 결과 크기 제한,
	 * SQL 실행 로그 / 이력 / 통계는 남기지 않는다.
	 * <ul>
	 *   <li>템플릿(#{} 등) 오류가 있으면 실행하지 않고 오류를 돌려준다.</li>
	 *   <li>analyze(실제 실행 계획)는 조회 문장만 허용한다. 끝나면 항상 rollback 한다.</li>
	 * </ul>
	 */
	public ResponseResult sqlExplain(SqlExecuteDTO sqlExecuteInfo, boolean analyze) throws Exception {
		DatabaseInfo dbinfo = sqlExecuteInfo.getDatabaseInfo();
		DBVenderType dbType = DBVenderType.getDBType(dbinfo.getType());
		com.varsql.core.sql.plan.ExecutionPlan executionPlan = com.varsql.core.db.MetaControlFactory.getDbInstanceFactory(dbType).getExecutionPlan();

		if(!executionPlan.isSupported() || (analyze && !executionPlan.isAnalyzeSupported())) {
			return ResponseResult.of(ResponseHeader.builder().resultCode(VarsqlAppCode.EC_SQL_EXECUTOR)
					.resultMessage(String.format("%s : %s", dbType.getName(), analyze && executionPlan.isSupported() ? "analyze execution plan is not supported" : "execution plan is not supported")).build(),
					ItemResponse.of(sqlExecuteInfo.getSql()));
		}

		ResponseResult<ListResponse<SqlSource>> parseInfo = SqlSourceBuilder.parseResponseResult(sqlExecuteInfo.getSql(), sqlExecuteInfo.getSqlParam(), dbType);

		// 파라미터 누락 / 템플릿 오류 : 실행하지 않는다
		String parseMessage = parseInfo.getHeader().getResultMessage();
		if(!StringUtils.isBlank(parseMessage)) {
			return ResponseResult.of(ResponseHeader.builder().resultCode(parseInfo.getHeader().getResultCode()).resultMessage(StringUtils.escape(parseMessage, EscapeType.html)).build(),
					ItemResponse.of(sqlExecuteInfo.getSql(), parseInfo.getBody().getMetadata()));
		}

		List<SqlSource> sqlList = parseInfo.getBody().getList();
		List<com.varsql.core.sql.plan.ExecutionPlanResult> plans = new ArrayList<>();

		if(sqlList.size() > EXPLAIN_MAX_STATEMENTS) {
			return ResponseResult.of(ResponseHeader.builder().resultCode(VarsqlAppCode.EC_SQL_EXECUTOR)
					.resultMessage(String.format("execution plan allows up to %s statements : %s", EXPLAIN_MAX_STATEMENTS, sqlList.size())).build(), ItemResponse.of(sqlExecuteInfo.getSql()));
		}

		// 같은 접속에서 이미 계획을 구하는 중이면 기다리지 않고 돌려보낸다
		java.util.concurrent.Semaphore permits = EXPLAIN_PERMITS.computeIfAbsent(dbinfo.getVconnid(), key -> new java.util.concurrent.Semaphore(EXPLAIN_CONCURRENCY));
		if(!permits.tryAcquire()) {
			return ResponseResult.of(ResponseHeader.builder().resultCode(VarsqlAppCode.EC_SQL_EXECUTOR)
					.resultMessage("execution plan is busy. try again later").build(), ItemResponse.of(sqlExecuteInfo.getSql()));
		}

		Connection conn = null;
		int sqldx = 0;
		try {
			conn = ConnectionFactory.getInstance().getConnection(dbinfo.getVconnid());
			conn.setAutoCommit(false);

			for (sqldx = 0; sqldx < sqlList.size(); sqldx++) {
				SqlSource sqlSource = sqlList.get(sqldx);
				if(analyze && !sqlSource.getCommand().isSelectCommand()) {
					throw new SQLException("analyze execution plan allows only select statement : " + sqlSource.getCommand().getCommandName());
				}
				com.varsql.core.sql.plan.ExecutionPlanResult plan = executionPlan.explain(conn, sqlSource, analyze);
				plan.setDbType(dbType.getName());
				if(plan.getText() != null && plan.getText().length() > EXPLAIN_MAX_TEXT) {
					plan.setText(plan.getText().substring(0, EXPLAIN_MAX_TEXT) + "\n...");
				}
				plans.add(plan);
			}
			return ResponseResult.list(plans);
		} catch (Throwable e) {
			String message = e instanceof SQLException
					? String.format("error code :%s ;\nsql state : %s ;\nmessage : %s", ((SQLException)e).getErrorCode(), ((SQLException)e).getSQLState(), e.getMessage())
					: e.getMessage();
			VarsqlAppCode resultCode = e instanceof ConnectionFactoryException ? VarsqlAppCode.EC_DB_POOL : VarsqlAppCode.EC_SQL;
			logger.warn("sqlExplain errorLine : {}, message : {}", sqldx, e.getMessage());
			return ResponseResult.of(ResponseHeader.builder().resultCode(resultCode).resultMessage(StringUtils.escape(message, EscapeType.html)).build(),
					ItemResponse.of(sqldx < sqlList.size() ? sqlList.get(sqldx) : sqlExecuteInfo.getSql(), Map.of(SQLTask.ERROR_LINE_KEY, sqldx)));
		} finally {
			permits.release();
			// 정리 중 오류가 나도 요청은 정상 응답한다(계획 결과 / 오류는 이미 정해졌다)
			try {
				if (conn != null && !conn.isClosed()) {
					// 계획을 구하면서 생긴 변경(PLAN_TABLE 등)은 남기지 않는다
					try { conn.rollback(); } catch (SQLException e) { logger.warn("sqlExplain rollback error : {}", e.getMessage()); }
					conn.setAutoCommit(true);
				}
			} catch (SQLException e) {
				logger.warn("sqlExplain cleanup error : {}", e.getMessage());
			} finally {
				if (conn != null) JdbcUtils.close(conn);
			}
		}
	}

	/**
	 * 데이터 내보내기.
	 * @param paramMap
	 * @param sqlExecuteInfo
	 * @param req
	 * @param res
	 */
	@SuppressWarnings("rawtypes")
	public ResponseResult dataExport(DataMap paramMap, SqlExecuteDTO sqlExecuteInfo, HttpServletRequest req, HttpServletResponse res) throws Exception {
		ResponseResult responseResult = ResponseResult.ok();
		
		String progressUid = HttpUtils.getString(req, "progressUid");
		String sessAttrKey = HttpSessionConstants.progressKey(progressUid);

		String objectName = sqlExecuteInfo.getObjectName();

		if(!ConnectionInfoManager.getInstance().getConnectionInfo(sqlExecuteInfo.getDatabaseInfo().getVconnid()).getSchema().equals(sqlExecuteInfo.getSchema())) {
			objectName = sqlExecuteInfo.getSchema()+"."+objectName;
		}

		StringBuilder reqQuerySb= new StringBuilder().append("select * from ").append(objectName).append(" where 1=1 ");

		String conditionQuery = paramMap.getString("conditionQuery");
		if(!StringUtils.isBlank(conditionQuery)) {
			conditionQuery = StringUtils.lTrim(conditionQuery);
			if(conditionQuery.startsWith("where")) {
				conditionQuery = conditionQuery.replaceFirst("where", "");
			}

			reqQuerySb.append(conditionQuery);
		}

		sqlExecuteInfo.setSqlParam("{}");
		sqlExecuteInfo.setSql(reqQuerySb.toString());

		String exportCharset = paramMap.getString("charset", VarsqlConstants.CHAR_SET);

		OutputStream outstream = null;
		AbstractWriter writer = null;
		
		HttpSession session = req.getSession();

		try {
			
			ProgressInfo progressInfo = new ProgressInfo();
			progressInfo.setTotalItemSize(1);
			progressInfo.setName(objectName);
			progressInfo.setItemIdx(1);
			
			session.setAttribute(sessAttrKey, progressInfo);

			VarsqlFileType exportType = sqlExecuteInfo.getExportType();

			Path fileExportPath = FileServiceUtils.getSavePath(UploadFileType.EXPORT);

			String downloadFilePath = FileUtils.pathConcat(fileExportPath.toAbsolutePath().toString(), exportType.concatExtension(DaraclUtils.generateUUID()));
			outstream = new FileOutputStream(downloadFilePath);

			if(VarsqlFileType.CSV.equals(exportType)){
				writer = new  CSVWriter(outstream, ',' , exportCharset);
			}else if(VarsqlFileType.JSON.equals(exportType)){
				sqlExecuteInfo.setFormatValue(false);
				writer = new JSONWriter(outstream, exportCharset);
			}else if(VarsqlFileType.XML.equals(exportType)){
				sqlExecuteInfo.setFormatValue(false);
				writer = new XMLWriter(outstream, "row" , exportCharset);
			}else if(VarsqlFileType.EXCEL.equals(exportType)){
				sqlExecuteInfo.setLimit( Long.valueOf( VarsqlFileType.EXCEL.getLimitCount()).intValue());
				sqlExecuteInfo.setUseColumnAlias(false);
				writer = new ExcelWriter(outstream);
			}else {
				writer = new SQLWriter(outstream, DBVenderType.getDBType(sqlExecuteInfo.getDatabaseInfo().getType()), sqlExecuteInfo.getExportObjectName(), exportCharset);
			}

			logger.debug("data export downloadFilePath :{} , query : {}", downloadFilePath, sqlExecuteInfo.getSql());

			final String tableName = sqlExecuteInfo.getExportObjectName();

			JobExecuteResult ser = new SelectExecutor().execute(sqlExecuteInfo, new SelectExecutorHandler(writer) {
				private boolean firstFlag = true;
				private int rowIdx = 0;

				@Override
				public boolean handle(SelectInfo handleParam) {
					if(firstFlag) {

						WriteMetadataInfo whi = new WriteMetadataInfo("exportInfo");

						List<ExportColumnInfo> columns = new LinkedList<ExportColumnInfo>();

						handleParam.getColumnInfoList().forEach(item->{
							columns.add(ExportColumnInfo.builder()
									.name(item.getLabel())
									.alias(item.getKey())
									.type(item.getDbType())
									.typeCode(item.getDbTypeCode())
									.number(item.isNumber())
									.lob(item.isLob()).build());
						});

						whi.addMetedata("tableName", tableName);
						whi.addMetedata("columns", columns);

						getWriter().setMetadata(whi);

						if(VarsqlFileType.SQL.equals(exportType)) {
							((SQLWriter)getWriter()).setColumnInfos(handleParam.getColumnInfoList());
						}
						firstFlag =false;
					}
					
					if(progressInfo != null) {
						progressInfo.setProgressContentLength(++rowIdx);
					}
					
					Object rowObj = handleParam.getRowObject(); 

					try {
						getWriter().addRow(rowObj);
					} catch (IOException e) {
						logger.error("error row idx : {}, info : {}", rowIdx, rowObj);
						logger.error(e.getMessage(), e);
						return false;
					}
					return true;
				}
			});

			writer.writeAndClose();

			if(ser.getResultCode() != null) {
				throw new DataDownloadException(ser.getResultCode(), ser.getMessage(), new VarsqlAppException(ser.getMessage()));
			}

			session.setAttribute(sessAttrKey, "complete");
			
			Map tableExportCount = new HashMap<>();
			tableExportCount.put(objectName, progressInfo.getProgressContentLength());
			
			File downloadFile = new File(downloadFilePath);

			String fileId = DaraclUtils.generateUUID();
			fileInfoEntityRepository.save(FileInfoEntity.builder().fileId(fileId)
				.fileContId(fileId)
				.fileDiv(UploadFileType.EXPORT.getDiv())
				.contGroupId(sqlExecuteInfo.getDatabaseInfo().getVconnid())
				.fileFieldName("exportTableData")
				.fileName(objectName+"_"+DateUtils.currentDate("yyyy-MM-dd") +"."+exportType.getExtension())
				.fileSize(downloadFile.length())
				.fileExt(exportType.getExtension())
				.filePath(downloadFile.getAbsolutePath())
				.customInfo(tableExportCount)
				.build());
			
			HashMap param = new HashMap();

			param.put("fileId", fileId);
			param.put("contId", "");
			
			responseResult = ResponseResult.item(VarsqlURLInfo.FILE_DOWNLOAD.getUrl(param));
		}catch(Exception e) {
			session.setAttribute(sessAttrKey, "fail");
			throw e;
		}finally {
			IOUtils.close(writer);
			IOUtils.close(outstream);
		}
		
		return responseResult; 
	}
	/**
	 *
	 * @Method Name  : gridDownload
	 * @Method 설명 : 그리드 데이터 다운로드.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 9.
	 * @변경이력  :
	 * @param sqlGridDownloadInfo
	 * @param req 
	 * @param res
	 * @throws IOException
	 */
	public void gridDownload(SqlGridDownloadInfo sqlGridDownloadInfo, HttpServletRequest req, HttpServletResponse res) throws IOException {
		VarsqlFileType exportType = sqlGridDownloadInfo.getExportType();

		String exportCharset = VarsqlConstants.CHAR_SET;
		String downloadName = StringUtils.isBlank(sqlGridDownloadInfo.getFileName())? "varsql-select-data" : sqlGridDownloadInfo.getFileName();

		if(StringUtils.isBlank(sqlGridDownloadInfo.getGridData()) && StringUtils.isBlank(sqlGridDownloadInfo.getHeaderInfo())) {
			throw new DataDownloadException("grid data null : "+ sqlGridDownloadInfo.toString());
		}
		
		AbstractWriter writer = null;
		JsonParser parser =null;

		try (OutputStream outstream = res.getOutputStream()){

			List<GridColumnInfo> columnInfos = DaraclUtils.jsonStringToObject(sqlGridDownloadInfo.getHeaderInfo(), new TypeReference<LinkedList<GridColumnInfo>>() {} , true);
			
			if(VarsqlFileType.CSV.equals(exportType)){
				writer = new  CSVWriter(outstream, ',' , exportCharset);
			}else if(VarsqlFileType.JSON.equals(exportType)){
				writer = new JSONWriter(outstream, exportCharset);
			}else if(VarsqlFileType.XML.equals(exportType)){
				writer = new XMLWriter(outstream, "row" , exportCharset);
			}else if(VarsqlFileType.EXCEL.equals(exportType)){
				
				int columnInfoSize= columnInfos.size(); 
	        	
	        	ExcelCellMetaInfo[] excelCellMetaInfo = new ExcelCellMetaInfo[columnInfoSize];
	        	
	        	for (int i = 0; i < columnInfoSize; i++) {
	        		GridColumnInfo item = columnInfos.get(i);
	        		excelCellMetaInfo[i] = new ExcelCellMetaInfo(item.getLabel(), item.getLabel(), 10, ExcelConstants.ALIGN.getAlign(item.getAlign()));
				}

				writer = new ExcelWriter(outstream, "data", excelCellMetaInfo);
			}

			VarsqlUtils.setResponseDownAttr(res, req, exportType.concatExtension(downloadName));

			
			logger.debug("grid download : {} " , columnInfos);
			
			Map<String,GridColumnInfo> gridColumnInfoMap = GridUtils.getKeyMap(columnInfos);

			parser =  new JsonFactory().createParser(sqlGridDownloadInfo.getGridData());
	        parser.nextToken();                          //start reading the file
	        Map<String,Object> rowInfo;
	        GridColumnInfo columnInfo;
	        JsonToken valueToken;
	        
	        while (parser.nextToken() != JsonToken.END_ARRAY) {    //loop until "}"
	        	rowInfo = new LinkedHashMap<>();
	        	while (parser.nextToken() != JsonToken.END_OBJECT) {

	        		columnInfo = GridUtils.getGridInfoForKey(parser.getCurrentName(), gridColumnInfoMap);

	        		if(columnInfo != null) {
	        			parser.nextToken();

	        			valueToken = parser.currentToken();

	        			if(valueToken==null || JsonToken.VALUE_NULL.equals(valueToken)) {
	        				rowInfo.put(columnInfo.getLabel(), null);
	        				continue; 
	        			}
	        			
	        			if(JsonToken.VALUE_FALSE.equals(valueToken) || JsonToken.VALUE_TRUE.equals(valueToken)){
	        				rowInfo.put(columnInfo.getLabel(), parser.getBooleanValue());
	        				continue; 
	        			}
	        			
	        			if(JsonToken.VALUE_NUMBER_INT.equals(valueToken) || JsonToken.VALUE_NUMBER_FLOAT.equals(valueToken)){
	        				if(ColumnJavaType.DECIMAL.equals(columnInfo.getType())) {
	        					rowInfo.put(columnInfo.getLabel(), parser.getDecimalValue());
	        				}else if(ColumnJavaType.FLOAT.equals(columnInfo.getType())) {
	        					rowInfo.put(columnInfo.getLabel(), parser.getFloatValue());
	        				}else if(ColumnJavaType.DOUBLE.equals(columnInfo.getType())) {
	        					rowInfo.put(columnInfo.getLabel(), parser.getDoubleValue());
	        				}else {
	        					rowInfo.put(columnInfo.getLabel(), parser.getNumberValue());
	        				}
		        			
	        				continue; 
	        			}
	        			
		        		rowInfo.put(columnInfo.getLabel(), parser.getText());
		        		
	        		}
	        	}
	        	writer.addRow(rowInfo);
	        }
	       
	        writer.writeAndClose();
	        parser.close();

			if(outstream !=null) outstream.close();
		}catch(Exception e) {
			
			logger.error(" param {} ", sqlGridDownloadInfo);
			logger.error(" gridDownload {}", e.getMessage(), e);
			
			throw new DataDownloadException(e.getMessage());
		}finally {
			IOUtils.close(writer);
			if(parser!=null)parser.close();
		}

	}
	
	/**
	 * 사용자 화면의 실행 취소. 요청한 사용자가 실행한 것만 취소한다(전체 취소는 매니저만 할 수 있다).
	 *
	 * @param requestUid 요청 ID(쉼표로 여러 개)
	 * @param owner 요청한 사용자(viewid)
	 */
	public String requestCancel(String requestUid, String owner) {
		SqlExecuteManager.getInstance().cancelStatements(java.util.Arrays.asList(requestUid.split(",")), owner);
		return "";
	}

	/**
	 * 매니저 화면의 실행 취소(주인을 가리지 않는다). all 이면 전체 취소
	 *
	 * @param requestUid
	 * @return
	 */
	public String requestCancel(String requestUid) {
		// 전체 취소
		if("all".equals(requestUid)) {
			SqlExecuteManager.getInstance().allCancel();
			return "";
		}
		
		// 여러 건은 함께 취소한다(취소가 듣지 않을 때 기다리는 시간을 건수만큼 쓰지 않는다)
		SqlExecuteManager.getInstance().cancelStatements(java.util.Arrays.asList(requestUid.split(",")));
		return "";
	}
}