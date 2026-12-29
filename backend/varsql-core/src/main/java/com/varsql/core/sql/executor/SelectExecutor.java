package com.varsql.core.sql.executor;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.executor.handler.SelectExecutorHandler;
import com.varsql.core.sql.executor.handler.SelectInfo;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLParamUtils;
import com.varsql.core.sql.util.SQLResultSetUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.utils.DaraclUtils;
import com.daracl.common.utils.StringUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: SelectExecutor.java
* @desc		: base sql executor
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class SelectExecutor implements Executor{

	private final Logger logger = LoggerFactory.getLogger(SelectExecutor.class);

	@Override
	public JobExecuteResult execute(SqlStatementInfo statementInfo) throws SQLException {
		return execute(statementInfo, null);
	}

	public JobExecuteResult execute(SqlStatementInfo statementInfo, SelectExecutorHandler resultHandler) throws SQLException {
		JobExecuteResult result = new JobExecuteResult();

		ResponseResult<ListResponse<SqlSource>> parseInfo = SqlSourceBuilder.parseResponseResult(statementInfo.getSql(), statementInfo.getSqlParam(), DBVenderType.getDBType(statementInfo.getDatabaseInfo().getType()));

		List<SqlSource> sqlList = parseInfo.getBody().getList();

		result.setStartTime(System.currentTimeMillis());

		SqlSource tmpSqlSource =sqlList.get(0);

		if(resultHandler==null) {
			resultHandler = getDefaultSelectHandler();
		}
		
		// 요청 ID 가 없으면(데이터 내보내기 · 백업 · Mig 등) 만들어 등록한다. 등록돼야 "실행 중인 SQL" 에 보이고 취소할 수 있다
		String requid = StringUtils.isBlank(statementInfo.getRequid$$()) ? DaraclUtils.generateUUID() : statementInfo.getRequid$$();
		String ip = StringUtils.isBlank(statementInfo.getIp()) ? "select-executor" : statementInfo.getIp();

		// 커넥션(취소가 듣지 않을 때 끊는 대상)과 statement 를 같은 실행 정보에 올린다
		SqlExecuteBean seb = SqlExecuteBean.builder().reqUid(requid).ip(ip).owner(statementInfo.getOwner()).build();

		Connection conn = null;
		PreparedStatement pstmt = null;
		ResultSet rs = null;
		try {
			String executeQuery = tmpSqlSource.getQuery();
			conn = ConnectionFactory.getInstance().getConnection(statementInfo.getDatabaseInfo().getVconnid());

			SqlExecuteManager.getInstance().addStatementInfo(seb, ExecuteStatementInfo.builder().conn(conn).build());
			logger.debug("execute query: {}", executeQuery);
			
			conn.setAutoCommit(false);
			
			pstmt = conn.prepareStatement(executeQuery);
			
			// request 실행 취소 정보 추가
			SqlExecuteManager.getInstance().addStatementInfo(seb, ExecuteStatementInfo.builder().statement(pstmt).sql(executeQuery).build());
			
			if(statementInfo.getLimit() > 0) {
				pstmt.setMaxRows(statementInfo.getLimit());
			}
			
			JdbcUtils.setStatementFetchSize(pstmt, statementInfo.getLimit());
			
			SQLParamUtils.setSqlParameter(pstmt, tmpSqlSource);

			rs = pstmt.executeQuery();

			SQLResultSetUtils.resultSetHandler(rs, statementInfo, resultHandler, statementInfo.isUseColumnAlias());
		} catch (Throwable e ) {
			result.setResultCode(VarsqlAppCode.EC_SQL_EXECUTOR);
			result.setMessage(" error message :  "+  e.getMessage());

			logger.error("select : {} ", e.getMessage(), e);
		}finally{
			if (conn != null && !conn.isClosed()) {
				conn.setAutoCommit(true);
				JdbcUtils.close(conn, pstmt, rs);
			}
			// request 실행 취소 정보 제거
			SqlExecuteManager.getInstance().removeStatementInfoOf(requid, statementInfo.getOwner());
		}
		result.setTotalCount(resultHandler.getTotalCount());
		result.setEndTime(System.currentTimeMillis());
		result.setResult(resultHandler.getResult());

		return result;
	}

	private SelectExecutorHandler getDefaultSelectHandler() {
		return new SelectExecutorHandler(null) {
			List selectList = new ArrayList();

			@Override
			public Object getResult() {
				return selectList;
			}

			@Override
			public boolean handle(SelectInfo selectInfo) {
				selectList.add(selectInfo.getRowObject());
				return true;
			}
		};
	}
}
