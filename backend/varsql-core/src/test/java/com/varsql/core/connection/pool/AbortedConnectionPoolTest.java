package com.varsql.core.connection.pool;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;

import org.apache.commons.dbcp2.PoolableConnection;
import org.apache.commons.dbcp2.PoolableConnectionFactory;
import org.apache.commons.dbcp2.PoolingDriver;
import org.apache.commons.pool2.impl.GenericObjectPool;
import org.apache.commons.pool2.impl.GenericObjectPoolConfig;
import org.junit.jupiter.api.Test;

import com.varsql.core.sql.beans.ExecuteStatementInfo;

/**
 * 실행 취소가 커넥션을 강제로 끊은(Connection.abort) 뒤의 풀 동작.
 * 끊긴 커넥션은 풀에서 버려지고 다음 요청에는 새 커넥션이 만들어져야 한다(실제 DBCP2 풀 + H2 메모리 DB).
 * 사용자 DB 풀은 DBCP2 만 쓴다(ConnectionFactory.connectionPoolType).
 * 커넥션을 돌려주는 순서는 SQLServiceImpl.sqlData 의 catch / finally 와 같다.
 *
 * H2 드라이버의 abort() 는 아무 일도 하지 않는다(끊기지 않는다). 그래서 abort() 가 JDBC 규격대로
 * 물리 커넥션을 닫는 드라이버(Oracle, PostgreSQL, MySQL, SQL Server 등)를 흉내 내 감싼다.
 */
class AbortedConnectionPoolTest {

	/** abort() 가 물리 커넥션을 닫는 드라이버 흉내 */
	private static Connection open(String url) throws SQLException {
		Connection real = DriverManager.getConnection(url, "sa", "");
		return (Connection) Proxy.newProxyInstance(AbortedConnectionPoolTest.class.getClassLoader(), new Class<?>[] { Connection.class }, (proxy, method, args) -> {
			if ("abort".equals(method.getName())) {
				real.close();
				return null;
			}
			try {
				return method.invoke(real, args);
			} catch (InvocationTargetException e) {
				throw e.getCause();
			}
		});
	}

	/** DB 쪽 세션 번호. 물리 커넥션이 바뀌면 달라진다 */
	private static int sessionId(Connection conn) throws SQLException {
		try (Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery("select session_id()")) {
			rs.next();
			return rs.getInt(1);
		}
	}

	/** SQLServiceImpl.sqlData 가 오류 뒤 커넥션을 정리하는 방식 */
	private static void releaseLikeSqlService(Connection conn) throws SQLException {
		if (conn != null && !conn.isClosed()) conn.rollback();

		if (conn != null && !conn.isClosed()) {
			conn.setAutoCommit(true);
			conn.close();
		}
	}

	@Test
	void dbcp2DiscardsAbortedConnectionAndCreatesNewOne() throws Exception {
		String name = "abort-" + UUID.randomUUID();
		String url = "jdbc:h2:mem:" + name + ";DB_CLOSE_DELAY=-1";

		// ConnectionDBCP2.createDataSource 와 같은 구성(PoolableConnectionFactory + GenericObjectPool + PoolingDriver)
		PoolableConnectionFactory factory = new PoolableConnectionFactory(() -> open(url), null);
		factory.setValidationQuery("select 1");
		GenericObjectPoolConfig<PoolableConnection> config = new GenericObjectPoolConfig<PoolableConnection>();
		config.setMaxTotal(1);	// 버려지지 않고 사용 중으로 남으면 다음 요청이 커넥션을 얻지 못한다
		config.setMaxWait(java.time.Duration.ofSeconds(3));
		GenericObjectPool<PoolableConnection> pool = new GenericObjectPool<PoolableConnection>(factory, config);
		factory.setPool(pool);

		Class.forName("org.apache.commons.dbcp2.PoolingDriver");
		PoolingDriver driver = (PoolingDriver) DriverManager.getDriver("jdbc:apache:commons:dbcp:");
		driver.registerPool(name, pool);

		try {
			Connection conn = DriverManager.getConnection("jdbc:apache:commons:dbcp:" + name);
			conn.setAutoCommit(false);
			int firstSession = sessionId(conn);
			Statement stmt = conn.createStatement();
			assertEquals(1, pool.getNumActive());

			// 실행 취소의 2단계: 커넥션 강제 종료
			ExecuteStatementInfo.builder().conn(conn).build().abortConnection();

			assertThrows(SQLException.class, () -> stmt.executeQuery("select 1"), "끊긴 커넥션의 실행은 오류로 끝난다");
			releaseLikeSqlService(conn);

			assertEquals(0, pool.getNumActive(), "끊긴 커넥션이 사용 중으로 남지 않는다");
			assertEquals(0, pool.getNumIdle(), "끊긴 커넥션은 풀로 돌아가지 않는다");
			assertEquals(1, pool.getDestroyedCount());

			try (Connection next = DriverManager.getConnection("jdbc:apache:commons:dbcp:" + name)) {
				assertFalse(next.isClosed());
				assertNotEquals(firstSession, sessionId(next), "새 물리 커넥션이 만들어진다");
			}
			assertEquals(2, pool.getCreatedCount());
			assertEquals(1, pool.getNumIdle());
		} finally {
			driver.closePool(name);
		}
	}
}
