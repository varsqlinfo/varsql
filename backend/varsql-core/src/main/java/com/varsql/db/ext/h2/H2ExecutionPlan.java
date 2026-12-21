package com.varsql.db.ext.h2;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanNode;
import com.varsql.core.sql.plan.ExecutionPlanResult;

/**
 * H2 실행계획. EXPLAIN [ANALYZE] 가 계획을 주석으로 넣은 SQL 을 글로 돌려준다.
 * 접근 경로 주석(스키마.테이블.tableScan, 스키마.인덱스: 조건)을 단계로 뽑는다.
 */
public class H2ExecutionPlan extends AbstractExecutionPlan {

	// 예: /* PUBLIC.TB_BOARD.tableScan */ , /* PUBLIC.PRIMARY_KEY_2: ID = 1 */ , /* scanCount: 5 */
	private static final Pattern COMMENT = Pattern.compile("/\\*\\s*(.+?)\\s*\\*/", Pattern.DOTALL);

	@Override
	public boolean isAnalyzeSupported() {
		return true;
	}

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, analyze);
		String text = firstColumnText(query(conn, (analyze ? "EXPLAIN ANALYZE " : "EXPLAIN ") + sqlOf(sqlSource), sqlSource));
		result.setText(text);
		result.setNodes(nodes(text));
		return result;
	}

	/** 계획 글의 접근 경로 주석 → 단계 목록(H2 는 단계 사이의 부모 관계를 주지 않아 한 줄로 늘어놓는다) */
	static List<ExecutionPlanNode> nodes(String text) {
		List<ExecutionPlanNode> nodes = new ArrayList<>();
		Matcher matcher = COMMENT.matcher(text);
		ExecutionPlanNode last = null;
		while (matcher.find()) {
			String comment = matcher.group(1).trim();
			if (comment.startsWith("scanCount:")) {
				// ANALYZE : 바로 앞 단계가 읽은 행 수
				if (last != null) last.setActualRows(number(comment.substring("scanCount:".length()).trim()));
				continue;
			}
			// 접근 경로는 스키마.이름 으로 시작한다(그 밖의 주석은 통계 등)
			int colon = comment.indexOf(':');
			String path = (colon < 0 ? comment : comment.substring(0, colon)).trim();
			if (!path.matches("[\\w$\"]+(\\.[\\w$\"]+)+")) continue;

			ExecutionPlanNode node = new ExecutionPlanNode();
			node.setId(String.valueOf(nodes.size() + 1));
			boolean fullScan = path.endsWith(".tableScan");
			node.setFullScan(fullScan);
			node.setOperation(fullScan ? "TABLE SCAN" : "INDEX");
			node.setObject(fullScan ? path.substring(0, path.length() - ".tableScan".length()) : path);
			node.setDetail(colon < 0 ? null : comment.substring(colon + 1).trim());
			nodes.add(node);
			last = node;
		}
		return nodes;
	}
}
