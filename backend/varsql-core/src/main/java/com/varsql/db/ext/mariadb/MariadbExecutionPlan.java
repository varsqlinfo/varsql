package com.varsql.db.ext.mariadb;

import java.sql.Connection;
import java.sql.SQLException;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.ExecutionPlanResult;
import com.varsql.db.ext.mysql.MysqlExecutionPlan;

/**
 * MariaDB 실행계획.
 * 예상 : EXPLAIN (MySQL 과 같은 표)
 * 실제 : ANALYZE (10.1 이상, EXPLAIN 표에 r_rows / r_filtered 가 더해진다)
 */
public class MariadbExecutionPlan extends MysqlExecutionPlan {

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, analyze);
		PlanTable table = query(conn, (analyze ? "ANALYZE " : "EXPLAIN ") + sqlOf(sqlSource), sqlSource);
		result.setColumns(table.columns);
		result.setRows(table.rows);
		result.setNodes(tableNodes(table));
		return result;
	}
}
