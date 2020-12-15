package com.varsql.core.sql.executor;

import java.sql.SQLException;

import com.varsql.core.db.valueobject.SqlStatementInfo;

/**
*
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: Executor.java
* @DESC		: query executor
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
 DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2020. 12. 11. 			ytkim			최초작성

*-----------------------------------------------------------------------------
*/
public interface SQLExecutor {
	
	public SQLExecuteResult update(SqlStatementInfo statementInfo) throws SQLException ;
	
	public SQLExecuteResult update(SqlStatementInfo statementInfo, BaseExecutorHandler resultHandler) throws SQLException ;

	public SQLExecuteResult select(SqlStatementInfo statementInfo) throws SQLException ;
	
	public SQLExecuteResult select(SqlStatementInfo statementInfo, BaseExecutorHandler resultHandler) throws SQLException ;
}
