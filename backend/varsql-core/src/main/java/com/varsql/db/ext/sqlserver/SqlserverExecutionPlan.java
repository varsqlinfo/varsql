package com.varsql.db.ext.sqlserver;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanNode;
import com.varsql.core.sql.plan.ExecutionPlanResult;
import com.varsql.core.sql.util.SQLParamUtils;

/**
 * SQL Server 실행계획(예상).
 * SET SHOWPLAN_ALL ON 상태에서 SQL 을 보내면 실행하지 않고 계획(표 : StmtText, NodeId, Parent, PhysicalOp ...)을 돌려준다.
 * 세션 설정이므로 같은 커넥션에서 켜고 반드시 끈다.
 */
public class SqlserverExecutionPlan extends AbstractExecutionPlan {

	private static final Pattern OBJECT = Pattern.compile("OBJECT:\\(([^)]+)\\)");

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, false);
		execute(conn, "SET SHOWPLAN_ALL ON");
		try {
			PlanTable table = showPlan(conn, sqlSource);
			result.setColumns(table.columns);
			result.setRows(table.rows);
			result.setNodes(showPlanTree(table));
		} finally {
			restore(conn, "SET SHOWPLAN_ALL OFF");
		}
		return result;
	}

	/** 계획 결과(StmtText 컬럼이 있는 결과)를 찾아 읽는다 */
	private PlanTable showPlan(Connection conn, SqlSource sqlSource) throws SQLException {
		PlanTable plan = new PlanTable();
		try (PreparedStatement pstmt = conn.prepareStatement(sqlOf(sqlSource))) {
			limit(pstmt);
			SQLParamUtils.setSqlParameter(pstmt, sqlSource);
			boolean hasResult = pstmt.execute();
			// 결과 수도 제한한다(끝나지 않는 반복 방지)
			for (int count = 0; (hasResult || pstmt.getUpdateCount() != -1) && count < 100; count++) {
				if (hasResult) {
					try (ResultSet rs = pstmt.getResultSet()) {
						PlanTable table = readTable(rs);
						if (plan.columns.isEmpty()) plan.columns.addAll(table.columns);
						// 문장이 여럿이면(배치) 계획 결과가 이어서 온다
						if (table.columns.equals(plan.columns)) plan.rows.addAll(table.rows);
					}
				}
				hasResult = pstmt.getMoreResults();
			}
		}
		return plan;
	}

	/** SHOWPLAN_ALL 행(NodeId / Parent) → 트리 */
	static List<ExecutionPlanNode> showPlanTree(PlanTable table) {
		List<ExecutionPlanNode> nodes = new ArrayList<>();
		List<String> parentIds = new ArrayList<>();
		for (Map<String, Object> row : table.rows) {
			ExecutionPlanNode node = new ExecutionPlanNode();
			node.setId(idText(value(row, "NodeId")));
			String physical = text(row, "PhysicalOp");
			String logical = text(row, "LogicalOp");
			String stmtText = text(row, "StmtText");
			// 맨 위 줄은 문장 자체(연산자가 없다)
			node.setOperation(physical != null ? (logical != null && !logical.equalsIgnoreCase(physical) ? physical + " (" + logical + ")" : physical) : join(" ", text(row, "Type"), null));
			String argument = text(row, "Argument");
			Matcher matcher = argument == null ? null : OBJECT.matcher(argument);
			node.setObject(matcher != null && matcher.find() ? matcher.group(1) : null);
			node.setCost(number(row, "TotalSubtreeCost"));
			node.setRows(number(row, "EstimateRows"));
			node.setDetail(stmtText == null ? null : stmtText.replaceAll("^[\\s|\\-]+", ""));
			node.setFullScan(physical != null && (physical.equalsIgnoreCase("Table Scan") || physical.equalsIgnoreCase("Clustered Index Scan") || physical.equalsIgnoreCase("Index Scan")));
			nodes.add(node);
			String parent = idText(value(row, "Parent"));
			parentIds.add("0".equals(parent) ? null : parent);
		}
		return tree(nodes, parentIds);
	}

	private static String idText(Object value) {
		if (value == null) return null;
		return value instanceof Number ? String.valueOf(((Number) value).longValue()) : value.toString().trim();
	}
}
