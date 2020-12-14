package com.varsql.core.db.executor;

import java.util.List;
import java.util.Map;

import com.varsql.core.sql.beans.GridColumnInfo;

public interface SQLExecutorHandler {
	boolean updateHandle(String sql, Map parameter);

	void selectHandle(Map rowObject, List<GridColumnInfo> columnInfoList);
}
