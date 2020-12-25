package com.varsql.core.sql.executor;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBType;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLParamUtils;
import com.varsql.core.sql.util.SQLResultSetUtils;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.utils.VartechUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: BaseExecutor.java
* @desc		: base sql executor
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class BaseExecutor implements SQLExecutor{

	private final Logger logger = LoggerFactory.getLogger(BaseExecutor.class);
	
	private int BATCH_COUNT = 1000; 
	
	@Override
	public SQLExecuteResult update(SqlStatementInfo statementInfo) throws SQLException {
		return update(statementInfo , null);
	}
	
	
	@Override
	public SQLExecuteResult update(SqlStatementInfo statementInfo, BaseExecutorHandler resultHandler) throws SQLException {
		
		SQLExecuteResult result = new SQLExecuteResult();
		
		Map sqlParamMap = VartechUtils.jsonStringToObject(statementInfo.getSqlParam(), HashMap.class);

		ResponseResult parseInfo=SqlSourceBuilder.parseResponseResult(statementInfo.getSql(), sqlParamMap, DBType.getDBType(statementInfo.getDbType()));

		List<SqlSource> sqlList = parseInfo.getItems();
		
		result.setStartTime(System.currentTimeMillis());

		SqlSource tmpSqlSource =null;
		int sqlIdx =0, sqlSize = sqlList.size();
		int addCount = 0;
		Connection conn = null;
		
		try {
			conn = ConnectionFactory.getInstance().getConnection(statementInfo.getVconnid());
			conn.setAutoCommit(false);
			
			Statement statement = conn.createStatement();
			
			boolean handleFlag = (resultHandler != null); 
			for (sqlIdx =0; sqlIdx <sqlSize; sqlIdx++){
				
				tmpSqlSource = sqlList.get(sqlIdx);
				resultHandler.addTotalCount();
				if(handleFlag){
					if(!resultHandler.updateHandle(tmpSqlSource.getQuery(), sqlParamMap)) {
						continue ;
					}
				};
				
				statement.addBatch(tmpSqlSource.getQuery());
				addCount++;
				
				if(addCount % BATCH_COUNT==0) {
					statement.executeBatch();
					statement.clearBatch();
				}
			}
			
			if(addCount % BATCH_COUNT != 0) {
				statement.executeBatch();
				statement.clearBatch();
			}
			
			conn.commit();
		} catch (Throwable e ) {
			if(conn != null) conn.rollback();
			
			result.setMessage("errorLine : "+sqlIdx +", error message :  "+  e.getMessage());

			logger.error("update : {} ", e.getMessage(), e);
		}finally{
			if(conn !=null){
				conn.setAutoCommit(true);
				JdbcUtils.close(conn);
			}
		}
		result.setTotalCount(resultHandler.getTotalCount());
		result.setEndTime(System.currentTimeMillis());
		result.setResult(addCount);
		
		return result; 
	}
	
	@Override
	public SQLExecuteResult select(SqlStatementInfo statementInfo) throws SQLException {
		return select(statementInfo, null);
	}

	@Override
	public SQLExecuteResult select(SqlStatementInfo statementInfo, BaseExecutorHandler resultHandler) throws SQLException {
		SQLExecuteResult result = new SQLExecuteResult();
		
		Map sqlParamMap = VartechUtils.jsonStringToObject(statementInfo.getSqlParam(), HashMap.class);
		
		ResponseResult parseInfo=SqlSourceBuilder.parseResponseResult(statementInfo.getSql(), sqlParamMap, DBType.getDBType(statementInfo.getDbType()));

		List<SqlSource> sqlList = parseInfo.getItems();
		
		result.setStartTime(System.currentTimeMillis());

		SqlSource tmpSqlSource =sqlList.get(0);
		
		if(resultHandler==null) {
			resultHandler = getDefaultSelectHandler();
		}

		Connection conn = null;
		PreparedStatement pstmt = null;
		ResultSet rs = null;
		try {
			conn = ConnectionFactory.getInstance().getConnection(statementInfo.getVconnid());
			
			pstmt = conn.prepareStatement(tmpSqlSource.getQuery());
			
			SQLParamUtils.setSqlParameter(pstmt, tmpSqlSource);
			
			rs = pstmt.executeQuery();
			
			SQLResultSetUtils.resultSetHandler(rs, statementInfo, resultHandler);
		} catch (Throwable e ) {
			result.setMessage(" error message :  "+  e.getMessage());

			logger.error("select : {} ", e.getMessage(), e);
		}finally{
			JdbcUtils.close(conn, pstmt, rs);
		}
		result.setTotalCount(resultHandler.getTotalCount());
		result.setEndTime(System.currentTimeMillis());
		result.setResult(resultHandler.getResult());
		
		return result; 
	}

	private BaseExecutorHandler getDefaultSelectHandler() {
		return new BaseExecutorHandler() {
			List selectList = new ArrayList();
			@Override
			public boolean updateHandle(String sql, Map parameter) {
				return false;
			}
			
			@Override
			public void selectHandle(Map rowObject, List<GridColumnInfo> columnInfoList) {
				selectList.add(rowObject);
			}
			
			@Override
			public Object getResult() {
				return selectList;
			}
		};
	}
}
