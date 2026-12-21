package com.varsql.core.sql.plan;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;

import com.varsql.core.sql.builder.SqlSource;

/** 실행계획을 지원하지 않는 DB */
public class ExecutionPlanOther implements ExecutionPlan {

	@Override
	public boolean isSupported() {
		return false;
	}

	@Override
	public boolean isAnalyzeSupported() {
		return false;
	}

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		throw new SQLFeatureNotSupportedException("execution plan is not supported");
	}
}
