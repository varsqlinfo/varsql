package com.varsql.db.ext.mysql;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanNode;
import com.varsql.core.sql.plan.ExecutionPlanResult;

/**
 * MySQL 실행계획.
 * 예상 : EXPLAIN (표 : id, select_type, table, type, key, rows, Extra ...)
 * 실제 : EXPLAIN ANALYZE (8.0.18 이상, 들여쓰기 글)
 */
public class MysqlExecutionPlan extends AbstractExecutionPlan {

	@Override
	public boolean isAnalyzeSupported() {
		return true;
	}

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, analyze);
		if (analyze) {
			String text = firstColumnText(query(conn, "EXPLAIN ANALYZE " + sqlOf(sqlSource), sqlSource));
			result.setText(text);
			result.setNodes(arrowTree(text));
			return result;
		}
		PlanTable table = query(conn, "EXPLAIN " + sqlOf(sqlSource), sqlSource);
		result.setColumns(table.columns);
		result.setRows(table.rows);
		result.setNodes(tableNodes(table));
		return result;
	}

	/** EXPLAIN 표의 한 줄(테이블 하나)을 한 단계로. 접근 방식(type) ALL 이 테이블 전체 읽기다 */
	protected static List<ExecutionPlanNode> tableNodes(PlanTable table) {
		List<ExecutionPlanNode> nodes = new ArrayList<>();
		for (Map<String, Object> row : table.rows) {
			ExecutionPlanNode node = new ExecutionPlanNode();
			node.setId(String.valueOf(nodes.size() + 1));
			String type = text(row, "type");
			node.setOperation(join(" / ", text(row, "select_type"), type));
			node.setObject(text(row, "table"));
			node.setRows(number(row, "rows"));
			// MariaDB ANALYZE : 실제 읽은 행 수
			node.setActualRows(number(row, "r_rows"));
			String key = text(row, "key");
			node.setDetail(join(", ", key == null ? null : "key=" + key, text(row, "ref") == null ? null : "ref=" + text(row, "ref"), text(row, "Extra")));
			node.setFullScan("ALL".equalsIgnoreCase(type));
			nodes.add(node);
		}
		return nodes;
	}
}
