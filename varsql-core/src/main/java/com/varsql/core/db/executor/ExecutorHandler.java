package com.varsql.core.db.executor;

import java.util.Map;

public interface ExecutorHandler {
	void handle(Map rowObject);
}
