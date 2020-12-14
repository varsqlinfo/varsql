package com.varsql.core.db.executor;

/**
 * -----------------------------------------------------------------------------
* @fileName		: BaseExecutorHandler.java
* @desc		: base sql executor
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public abstract class BaseExecutorHandler implements SQLExecutorHandler{

	private SQLExecuteResult result;
	
	public SQLExecuteResult getResult() {
		return this.result;
	}

	public void setResult(SQLExecuteResult result) {
		this.result = result; 
	}
}
