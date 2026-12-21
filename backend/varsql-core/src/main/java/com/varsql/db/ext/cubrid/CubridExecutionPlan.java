package com.varsql.db.ext.cubrid;

import java.lang.reflect.Method;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.sql.Statement;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.plan.AbstractExecutionPlan;
import com.varsql.core.sql.plan.ExecutionPlanResult;

/**
 * CUBRID 실행계획(예상).
 * CUBRID 는 EXPLAIN 문이 없고 JDBC 드라이버의 CUBRIDStatement.getQueryplan(sql) 이 계획을 글로 돌려준다.
 * 드라이버는 따로 올린 클래스 로더에 있으므로 리플렉션으로 부른다. 바인딩 값은 쓰지 않는다(? 그대로 계획을 구한다).
 */
public class CubridExecutionPlan extends AbstractExecutionPlan {

	@Override
	public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException {
		ExecutionPlanResult result = newResult(sqlSource, false);
		try (Statement stmt = conn.createStatement()) {
			limit(stmt);
			Object target = stmt;
			Method method = findMethod(target);
			// 커넥션 풀이 감싼 Statement 면 드라이버의 Statement 를 꺼낸다
			for (int depth = 0; method == null && depth < 5; depth++) {
				Object inner = delegate(target);
				if (inner == null || inner == target) break;
				target = inner;
				method = findMethod(target);
			}
			if (method == null) {
				throw new SQLFeatureNotSupportedException("CUBRID jdbc driver does not provide getQueryplan");
			}
			Object plan = method.invoke(target, sqlOf(sqlSource));
			result.setText(plan == null ? "" : plan.toString().trim());
		} catch (ReflectiveOperationException e) {
			Throwable cause = e.getCause() == null ? e : e.getCause();
			if (cause instanceof SQLException) throw (SQLException) cause;
			throw new SQLException("execution plan error : " + cause.getMessage(), cause);
		}
		return result;
	}

	private static Method findMethod(Object target) {
		try {
			Method method = target.getClass().getMethod("getQueryplan", String.class);
			method.setAccessible(true);
			return method;
		} catch (ReflectiveOperationException | RuntimeException e) {
			return null;
		}
	}

	/** 감싼 Statement(DBCP DelegatingStatement 등) 안의 것 */
	private static Object delegate(Object target) {
		for (String name : new String[] { "getInnermostDelegate", "getDelegate" }) {
			try {
				Method method = target.getClass().getMethod(name);
				Object inner = method.invoke(target);
				if (inner != null) return inner;
			} catch (ReflectiveOperationException | RuntimeException e) {
				// 다음 이름으로
			}
		}
		return null;
	}
}
