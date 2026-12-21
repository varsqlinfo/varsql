package com.varsql.db.ext.oracle;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanNode;
import com.varsql.core.sql.plan.ExecutionPlanResult;
import com.varsql.core.sql.util.SQLParamUtils;

/**
 * Oracle 실행계획(예상).
 * EXPLAIN PLAN SET STATEMENT_ID = '..' FOR sql 로 PLAN_TABLE 에 넣고, 같은 커넥션에서 PLAN_TABLE 을 읽어 트리로 만든다.
 * 글(DBMS_XPLAN.DISPLAY)은 쓸 수 있을 때만 함께 준다. PLAN_TABLE 에 넣은 행은 부르는 쪽의 rollback 으로 지워진다.
 */
public class OracleExecutionPlan extends AbstractExecutionPlan {

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, false);
		String statementId = "VSQL" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);

		try (PreparedStatement pstmt = conn.prepareStatement("EXPLAIN PLAN SET STATEMENT_ID = '" + statementId + "' FOR " + sqlOf(sqlSource))) {
			limit(pstmt);
			SQLParamUtils.setSqlParameter(pstmt, sqlSource);
			pstmt.execute();
		}

		// 버전 / 제품(Tibero)마다 컬럼이 조금 달라 * 로 읽고 이름으로 찾는다
		PlanTable table = queryPlan(conn, "SELECT * FROM PLAN_TABLE WHERE STATEMENT_ID = ? ORDER BY ID", statementId);
		result.setColumns(table.columns);
		result.setRows(table.rows);
		result.setNodes(planTableTree(table));

		try {
			result.setText(firstColumnText(queryPlan(conn, displaySql(), statementId)));
		} catch (SQLException e) {
			// DBMS_XPLAN 을 쓸 수 없으면 표 / 트리만 준다
		}
		return result;
	}

	/** 글로 된 계획을 읽는 SQL(? = STATEMENT_ID) */
	protected String displaySql() {
		return "SELECT PLAN_TABLE_OUTPUT FROM TABLE(DBMS_XPLAN.DISPLAY('PLAN_TABLE', ?, 'TYPICAL'))";
	}

	private PlanTable queryPlan(Connection conn, String sql, String statementId) throws SQLException {
		try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
			limit(pstmt);
			pstmt.setString(1, statementId);
			try (ResultSet rs = pstmt.executeQuery()) {
				return readTable(rs);
			}
		}
	}

	/** PLAN_TABLE 행(ID / PARENT_ID) → 트리 */
	static List<ExecutionPlanNode> planTableTree(PlanTable table) {
		List<ExecutionPlanNode> nodes = new ArrayList<>();
		List<String> parentIds = new ArrayList<>();
		for (Map<String, Object> row : table.rows) {
			ExecutionPlanNode node = new ExecutionPlanNode();
			node.setId(idText(value(row, "ID")));
			String operation = text(row, "OPERATION");
			String options = text(row, "OPTIONS");
			node.setOperation(join(" ", operation, options));
			node.setObject(join(".", text(row, "OBJECT_OWNER"), text(row, "OBJECT_NAME")));
			node.setCost(number(row, "COST"));
			node.setRows(number(row, "CARDINALITY"));
			String access = text(row, "ACCESS_PREDICATES");
			String filter = text(row, "FILTER_PREDICATES");
			node.setDetail(join(", ", access == null ? null : "access: " + access, filter == null ? null : "filter: " + filter));
			node.setFullScan("TABLE ACCESS".equalsIgnoreCase(operation) && options != null && options.toUpperCase().contains("FULL"));
			nodes.add(node);
			parentIds.add(idText(value(row, "PARENT_ID")));
		}
		return tree(nodes, parentIds);
	}

	/** 번호(NUMBER)는 정수 글자로 */
	private static String idText(Object value) {
		if (value == null) return null;
		return value instanceof Number ? String.valueOf(((Number) value).longValue()) : value.toString().trim();
	}
}
