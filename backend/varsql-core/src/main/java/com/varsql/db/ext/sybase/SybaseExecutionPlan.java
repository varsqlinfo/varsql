package com.varsql.db.ext.sybase;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.SQLWarning;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanResult;
import com.varsql.core.sql.util.SQLParamUtils;

/**
 * Sybase ASE 실행계획(예상).
 * SET SHOWPLAN ON + SET NOEXEC ON 상태에서 SQL 을 보내면 실행하지 않고 계획을 메시지(SQLWarning)로 돌려준다.
 * 세션 설정이므로 같은 커넥션에서 켜고 반드시 끈다(NOEXEC 를 먼저 꺼야 다음 SET 이 실행된다).
 */
public class SybaseExecutionPlan extends AbstractExecutionPlan {

	/** 모으는 계획 글 길이 제한 */
	private static final int MAX_TEXT = 500_000;

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, false);
		execute(conn, "SET SHOWPLAN ON");
		try {
			execute(conn, "SET NOEXEC ON");
			try (PreparedStatement pstmt = conn.prepareStatement(sqlOf(sqlSource))) {
				limit(pstmt);
				SQLParamUtils.setSqlParameter(pstmt, sqlSource);
				StringBuilder sb = new StringBuilder();
				boolean hasResult = pstmt.execute();
				int count = 0;
				do {
					for (SQLWarning warning = pstmt.getWarnings(); warning != null && sb.length() < MAX_TEXT; warning = warning.getNextWarning()) {
						if (sb.length() > 0) sb.append('\n');
						sb.append(warning.getMessage() == null ? "" : warning.getMessage().replaceAll("\\s+$", ""));
					}
					pstmt.clearWarnings();
					hasResult = pstmt.getMoreResults();
				} while ((hasResult || pstmt.getUpdateCount() != -1) && ++count < 100);
				result.setText(sb.toString());
			}
		} finally {
			restore(conn, "SET NOEXEC OFF");
			restore(conn, "SET SHOWPLAN OFF");
		}
		return result;
	}
}
