package com.varsql.core.sql.plan;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.util.SQLParamUtils;

/** 실행계획 제공자 공통 기능(SQL 실행, 표 읽기, 트리 만들기) */
public abstract class AbstractExecutionPlan implements ExecutionPlan {

	private static final Pattern END_SEMICOLON = Pattern.compile(";\\s*$");

	/** 계획을 구하는 문장 하나의 시간 제한(초). 넘으면 DB 가 취소한다(실제 실행 계획이 오래 걸릴 때 등) */
	public static final int TIMEOUT_SECONDS = 30;
	/** 읽는 계획 줄 수 제한. 넘는 줄은 버린다(메모리 보호) */
	public static final int MAX_ROWS = 5000;

	@Override
	public boolean isSupported() {
		return true;
	}

	@Override
	public boolean isAnalyzeSupported() {
		return false;
	}

	/** 실행할 SQL(끝의 ; 제외) */
	protected static String sqlOf(SqlSource sqlSource) {
		return END_SEMICOLON.matcher(sqlSource.getQuery()).replaceFirst("").trim();
	}

	protected ExecutionPlanResult newResult(SqlSource sqlSource, boolean analyze) {
		ExecutionPlanResult result = new ExecutionPlanResult();
		result.setSql(sqlOf(sqlSource));
		result.setAnalyze(analyze);
		return result;
	}

	/** 결과가 있는 SQL 을 실행해 표로 읽는다. sqlSource 가 있으면 그 파라미터를 바인딩한다 */
	protected PlanTable query(Connection conn, String sql, SqlSource sqlSource) throws SQLException {
		try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
			limit(pstmt);
			if (sqlSource != null) {
				SQLParamUtils.setSqlParameter(pstmt, sqlSource);
			}
			try (ResultSet rs = pstmt.executeQuery()) {
				return readTable(rs);
			}
		}
	}

	protected void execute(Connection conn, String sql) throws SQLException {
		try (Statement stmt = conn.createStatement()) {
			limit(stmt);
			stmt.execute(sql);
		}
	}

	/** 시간 제한을 건다. 지원하지 않는 드라이버는 그대로 둔다 */
	protected static void limit(Statement stmt) {
		try {
			stmt.setQueryTimeout(TIMEOUT_SECONDS);
		} catch (SQLException | RuntimeException e) {
			// 시간 제한을 지원하지 않는 드라이버
		}
	}

	/**
	 * 바꾼 세션 설정(SHOWPLAN, NOEXEC 등)을 되돌린다.
	 * 되돌리지 못하면 그 커넥션은 풀로 돌아가 다른 SQL 을 망가뜨리므로(실행하지 않고 계획만 돌려주는 상태) 물리 커넥션을 닫아 버린다.
	 */
	protected void restore(Connection conn, String sql) {
		try {
			execute(conn, sql);
		} catch (SQLException | RuntimeException e) {
			discard(conn);
		}
	}

	/** 물리 커넥션을 닫아 풀이 다시 쓰지 못하게 한다(풀은 닫힌 커넥션을 버린다) */
	protected static void discard(Connection conn) {
		Connection target = conn;
		try {
			java.lang.reflect.Method method = conn.getClass().getMethod("getInnermostDelegate");
			Object inner = method.invoke(conn);
			if (inner instanceof Connection) target = (Connection) inner;
		} catch (ReflectiveOperationException | RuntimeException e) {
			// 감싼 커넥션이 아니면 그대로 닫는다
		}
		try {
			target.close();
		} catch (SQLException | RuntimeException e) {
			// 이미 닫혔거나 닫을 수 없으면 더 할 것이 없다
		}
	}

	protected static PlanTable readTable(ResultSet rs) throws SQLException {
		ResultSetMetaData meta = rs.getMetaData();
		int count = meta.getColumnCount();
		PlanTable table = new PlanTable();
		for (int i = 1; i <= count; i++) {
			table.columns.add(meta.getColumnLabel(i));
		}
		while (rs.next() && table.rows.size() < MAX_ROWS) {
			Map<String, Object> row = new LinkedHashMap<>();
			for (int i = 1; i <= count; i++) {
				Object value = rs.getObject(i);
				// 숫자 / 논리값이 아니면 글자로(CLOB, 날짜 등)
				if (value != null && !(value instanceof Number) && !(value instanceof Boolean)) {
					value = rs.getString(i);
				}
				row.put(table.columns.get(i - 1), value);
			}
			table.rows.add(row);
		}
		return table;
	}

	/** 표의 첫 컬럼을 줄로 이어 붙인다(글로 주는 실행계획) */
	protected static String firstColumnText(PlanTable table) {
		StringBuilder sb = new StringBuilder();
		for (Map<String, Object> row : table.rows) {
			Object value = row.isEmpty() ? null : row.values().iterator().next();
			if (sb.length() > 0) sb.append('\n');
			sb.append(value == null ? "" : value.toString());
		}
		return sb.toString();
	}

	/** 컬럼 이름의 대소문자를 가리지 않고 값을 찾는다 */
	protected static Object value(Map<String, Object> row, String name) {
		for (Map.Entry<String, Object> entry : row.entrySet()) {
			if (entry.getKey().equalsIgnoreCase(name)) return entry.getValue();
		}
		return null;
	}

	protected static String text(Map<String, Object> row, String name) {
		Object value = value(row, name);
		if (value == null) return null;
		String text = value.toString().trim();
		return text.isEmpty() ? null : text;
	}

	protected static Double number(Object value) {
		if (value == null) return null;
		if (value instanceof Number) return ((Number) value).doubleValue();
		try {
			return Double.valueOf(value.toString().trim());
		} catch (NumberFormatException e) {
			return null;
		}
	}

	protected static Double number(Map<String, Object> row, String name) {
		return number(value(row, name));
	}

	/** null / 빈 값을 빼고 구분자로 잇는다 */
	protected static String join(String delimiter, String... values) {
		StringBuilder sb = new StringBuilder();
		for (String value : values) {
			if (value == null || value.isEmpty()) continue;
			if (sb.length() > 0) sb.append(delimiter);
			sb.append(value);
		}
		return sb.length() == 0 ? null : sb.toString();
	}

	/**
	 * 번호 / 부모 번호로 트리를 만든다. 부모를 찾지 못한 노드는 맨 위에 둔다.
	 *
	 * @param nodes 순서대로의 노드(id 가 번호)
	 * @param parentIds nodes 와 같은 순서의 부모 번호(없으면 null)
	 */
	protected static List<ExecutionPlanNode> tree(List<ExecutionPlanNode> nodes, List<String> parentIds) {
		Map<String, ExecutionPlanNode> byId = new LinkedHashMap<>();
		for (ExecutionPlanNode node : nodes) {
			byId.put(node.getId(), node);
		}
		List<ExecutionPlanNode> roots = new ArrayList<>();
		for (int i = 0; i < nodes.size(); i++) {
			ExecutionPlanNode node = nodes.get(i);
			String parentId = parentIds.get(i);
			ExecutionPlanNode parent = parentId == null || parentId.equals(node.getId()) ? null : byId.get(parentId);
			if (parent == null) roots.add(node);
			else parent.getChildren().add(node);
		}
		return roots;
	}

	private static final Pattern ARROW_COST = Pattern.compile("\\(cost=([0-9.eE+]+)(?:\\.\\.([0-9.eE+]+))?\\s+rows=([0-9.eE+]+)");
	private static final Pattern ARROW_ACTUAL = Pattern.compile("\\(actual time=([0-9.eE+]+)\\.\\.([0-9.eE+]+)\\s+rows=([0-9.eE+]+)");

	/**
	 * 들여쓰기와 "->" 로 단계를 나타내는 글(MySQL EXPLAIN ANALYZE / FORMAT=TREE)을 트리로 바꾼다.
	 * 예: {@code -> Nested loop inner join  (cost=1.05 rows=1) (actual time=0.05..0.06 rows=1 loops=1)}
	 */
	protected static List<ExecutionPlanNode> arrowTree(String text) {
		List<ExecutionPlanNode> roots = new ArrayList<>();
		List<ExecutionPlanNode> stack = new ArrayList<>();
		List<Integer> indents = new ArrayList<>();
		int seq = 0;
		for (String line : text.split("\\r?\\n")) {
			int arrow = line.indexOf("->");
			if (arrow < 0 || !line.substring(0, arrow).trim().isEmpty()) continue;
			String body = line.substring(arrow + 2).trim();
			ExecutionPlanNode node = new ExecutionPlanNode();
			node.setId(String.valueOf(++seq));
			int paren = body.indexOf("  (");
			node.setOperation(paren > 0 ? body.substring(0, paren).trim() : body);
			Matcher cost = ARROW_COST.matcher(body);
			if (cost.find()) {
				node.setCost(number(cost.group(2) != null ? cost.group(2) : cost.group(1)));
				node.setRows(number(cost.group(3)));
			}
			Matcher actual = ARROW_ACTUAL.matcher(body);
			if (actual.find()) {
				node.setActualTime(number(actual.group(2)));
				node.setActualRows(number(actual.group(3)));
			}
			node.setFullScan(node.getOperation().toLowerCase().startsWith("table scan"));
			while (!indents.isEmpty() && indents.get(indents.size() - 1) >= arrow) {
				indents.remove(indents.size() - 1);
				stack.remove(stack.size() - 1);
			}
			if (stack.isEmpty()) roots.add(node);
			else stack.get(stack.size() - 1).getChildren().add(node);
			stack.add(node);
			indents.add(arrow);
		}
		return roots;
	}

	/** 결과 표(컬럼 이름 + 행) */
	public static class PlanTable {
		public final List<String> columns = new ArrayList<>();
		public final List<Map<String, Object>> rows = new ArrayList<>();
	}
}
