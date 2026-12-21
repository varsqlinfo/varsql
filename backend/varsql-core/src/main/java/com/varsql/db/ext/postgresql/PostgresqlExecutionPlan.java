package com.varsql.db.ext.postgresql;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanNode;
import com.varsql.core.sql.plan.ExecutionPlanResult;

/**
 * PostgreSQL 실행계획. EXPLAIN (FORMAT JSON[, ANALYZE]) 의 JSON 을 트리로 바꾼다.
 * 예상 계획은 글(EXPLAIN)도 함께 준다. 실제 계획은 두 번 실행하지 않도록 JSON 만 준다.
 */
public class PostgresqlExecutionPlan extends AbstractExecutionPlan {

	private static final ObjectMapper MAPPER = new ObjectMapper();
	private static final String[] DETAIL_KEYS = { "Index Cond", "Recheck Cond", "Hash Cond", "Merge Cond", "Join Filter", "Filter", "Sort Key", "Group Key" };

	@Override
	public boolean isAnalyzeSupported() {
		return true;
	}

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, analyze);
		String sql = sqlOf(sqlSource);
		String json = firstColumnText(query(conn, "EXPLAIN (" + (analyze ? "ANALYZE, " : "") + "FORMAT JSON) " + sql, sqlSource));
		result.setNodes(nodes(json));
		result.setText(analyze ? json : firstColumnText(query(conn, "EXPLAIN " + sql, sqlSource)));
		return result;
	}

	/** EXPLAIN (FORMAT JSON) 결과 → 트리 */
	static List<ExecutionPlanNode> nodes(String json) throws SQLException {
		List<ExecutionPlanNode> roots = new ArrayList<>();
		try {
			JsonNode root = MAPPER.readTree(json);
			int[] seq = { 0 };
			for (JsonNode statement : root.isArray() ? root : MAPPER.createArrayNode().add(root)) {
				JsonNode plan = statement.get("Plan");
				if (plan != null) roots.add(node(plan, seq));
			}
		} catch (java.io.IOException e) {
			throw new SQLException("execution plan parse error : " + e.getMessage(), e);
		}
		return roots;
	}

	private static ExecutionPlanNode node(JsonNode plan, int[] seq) {
		ExecutionPlanNode node = new ExecutionPlanNode();
		node.setId(String.valueOf(++seq[0]));
		String type = string(plan, "Node Type");
		String joinType = string(plan, "Join Type");
		node.setOperation(joinType == null || "Inner".equals(joinType) ? type : type + " (" + joinType + ")");
		node.setObject(join(" / ", string(plan, "Relation Name"), string(plan, "Index Name")));
		node.setCost(number(plan.get("Total Cost") == null ? null : plan.get("Total Cost").asText()));
		node.setRows(number(plan.get("Plan Rows") == null ? null : plan.get("Plan Rows").asText()));
		node.setActualRows(number(plan.get("Actual Rows") == null ? null : plan.get("Actual Rows").asText()));
		node.setActualTime(number(plan.get("Actual Total Time") == null ? null : plan.get("Actual Total Time").asText()));
		String[] details = new String[DETAIL_KEYS.length];
		for (int i = 0; i < DETAIL_KEYS.length; i++) {
			JsonNode value = plan.get(DETAIL_KEYS[i]);
			details[i] = value == null ? null : DETAIL_KEYS[i] + ": " + (value.isValueNode() ? value.asText() : value.toString());
		}
		node.setDetail(join(", ", details));
		node.setFullScan("Seq Scan".equals(type));
		JsonNode children = plan.get("Plans");
		if (children != null) {
			for (JsonNode child : children) {
				node.getChildren().add(node(child, seq));
			}
		}
		return node;
	}

	private static String string(JsonNode plan, String name) {
		JsonNode value = plan.get(name);
		return value == null || value.isNull() ? null : value.asText();
	}
}
