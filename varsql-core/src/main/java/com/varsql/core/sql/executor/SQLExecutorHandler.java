package com.varsql.core.sql.executor;

import java.util.List;
import java.util.Map;

import com.varsql.core.sql.beans.GridColumnInfo;

public interface SQLExecutorHandler {
	default Object getResult() {
		return null;
	} 
	
	boolean updateHandle(String sql, Map parameter);

	void selectHandle(Map rowObject, List<GridColumnInfo> columnInfoList);
}
