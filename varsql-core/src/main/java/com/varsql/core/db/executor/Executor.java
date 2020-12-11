package com.varsql.core.db.executor;

import java.util.List;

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
public interface Executor {
	
	public int update(SqlStatementInfo statementInfo);
	public void update(SqlStatementInfo statementInfo, ExecutorHandler resultHandler);

	public <E> List<E> select(SqlStatementInfo statementInfo);
	public void select(SqlStatementInfo statementInfo , ExecutorHandler resultHandler);
}
