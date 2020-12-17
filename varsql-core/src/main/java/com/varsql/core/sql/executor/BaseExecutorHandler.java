package com.varsql.core.sql.executor;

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
	long totalCount = 0;
	
	public long getTotalCount() {
		return totalCount;
	}
	
	public void addTotalCount() {
		++totalCount;
	}
}
