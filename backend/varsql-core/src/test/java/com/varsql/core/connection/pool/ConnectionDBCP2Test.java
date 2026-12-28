package com.varsql.core.connection.pool;

import static org.junit.jupiter.api.Assertions.*;

import java.sql.Connection;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.meta.DBVersionInfo;
import com.varsql.core.exception.ConnectionFactoryException;

/**
 * createDataSource()/getConnection() for a real, working pool need a loaded JDBC driver
 * (JdbcDriverLoader, which itself loads driver jars from disk), so those happy paths are
 * out of scope for a unit test here. The error/no-op paths below don't need any of that.
 */
class ConnectionDBCP2Test {

	@Test
	void constructsWithoutThrowing() {
		assertDoesNotThrow(ConnectionDBCP2::new);
	}

	/** 계정이 없는 DB(SQLite 등)는 user / password 가 null 이어도 접속 속성을 만든다 */
	@Test
	void setConnectionOptionSkipsNullUserAndPassword() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		ConnectionInfo connInfo = ConnectionInfo.builder().connid("no-account").build();

		Properties properties = assertDoesNotThrow(() -> pool.setConnectionOption(connInfo, null));

		assertFalse(properties.containsKey("user"));
		assertFalse(properties.containsKey("password"));
	}

	/** DB 종류가 정한 기본 속성이 들어가고, 커넥션 옵션에 같은 키가 있으면 그 값이 우선한다 */
	@Test
	void setConnectionOptionAppliesDbDefaultsAndLetsUserOverride() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		ConnectionInfo connInfo = ConnectionInfo.builder().connid("defaults")
				.version(DBVersionInfo.builder(-1, -1, -1).defaultConnectionOptions(Map.of("opt_a", "true", "opt_b", "1")).build()).build();

		assertEquals("true", pool.setConnectionOption(connInfo, null).getProperty("opt_a"));

		Properties overridden = pool.setConnectionOption(connInfo, Map.of("opt_a", "false"));
		assertEquals("false", overridden.getProperty("opt_a"));
		assertEquals("1", overridden.getProperty("opt_b"));
	}

	@Test
	void poolShutdownOnUnregisteredPoolNameIsNoop() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();

		assertDoesNotThrow(() -> pool.poolShutdown("unregistered-" + UUID.randomUUID()));
	}

	@Test
	void getConnectionThrowsForUnregisteredPool() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		ConnectionInfo connInfo = ConnectionInfo.builder().connid("unregistered-" + UUID.randomUUID()).build();

		assertThrows(ConnectionFactoryException.class, () -> pool.getConnection(connInfo));
	}

	@Test
	void getConnectionOptionsParsesSemicolonDelimitedPairs() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();

		Map options = pool.getConnectionOptions("useSSL=false;serverTimezone=UTC");

		assertEquals("false", options.get("useSSL"));
		assertEquals("UTC", options.get("serverTimezone"));
	}

	@Test
	void getConnectionOptionsReturnsNullForBlankInput() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();

		assertNull(pool.getConnectionOptions(""));
		assertNull(pool.getConnectionOptions(null));
	}

	@Test
	void poolOptionsUseDefaultsWhenNotGiven() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		Map options = pool.getConnectionOptions("useSSL=false");

		assertEquals(ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES, pool.getIdleEvictMinutes(options));
		assertEquals(ConnectionContants.DEFAULT_TRANSACTION_ISOLATION, pool.getTransactionIsolation(options));
		assertNull(pool.findTransactionIsolation(options));
		assertEquals(ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES, pool.getIdleEvictMinutes(null));
	}

	@Test
	void poolOptionsOverrideDefaultsIgnoringKeyCase() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		Map options = pool.getConnectionOptions(
				ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES + "=5;"
				+ ConnectionContants.OPTION_TRANSACTION_ISOLATION.toLowerCase() + "=read_uncommitted");

		assertEquals(5L, pool.getIdleEvictMinutes(options));
		assertEquals(Connection.TRANSACTION_READ_UNCOMMITTED, pool.getTransactionIsolation(options));
	}

	@Test
	void transactionIsolationAcceptsPrefixedNameAndNumber() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();

		assertEquals(Connection.TRANSACTION_SERIALIZABLE, pool.getTransactionIsolation(
				pool.getConnectionOptions(ConnectionContants.OPTION_TRANSACTION_ISOLATION + "=TRANSACTION_SERIALIZABLE")));
		assertEquals(Connection.TRANSACTION_REPEATABLE_READ, pool.getTransactionIsolation(
				pool.getConnectionOptions(ConnectionContants.OPTION_TRANSACTION_ISOLATION + "=" + Connection.TRANSACTION_REPEATABLE_READ)));
		assertEquals("TRANSACTION_READ_COMMITTED", AbstractConnectionPool.toTransactionIsolationName(Connection.TRANSACTION_READ_COMMITTED));
	}

	@Test
	void invalidPoolOptionsFallBackToDefaults() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		Map options = pool.getConnectionOptions(
				ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES + "=0;" + ConnectionContants.OPTION_TRANSACTION_ISOLATION + "=DIRTY");

		assertEquals(ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES, pool.getIdleEvictMinutes(options));
		assertEquals(ConnectionContants.DEFAULT_TRANSACTION_ISOLATION, pool.getTransactionIsolation(options));
		assertEquals(ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES, pool.getIdleEvictMinutes(
				pool.getConnectionOptions(ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES + "=abc")));
	}

	@Test
	void poolOptionsAreNotPassedToDriverProperties() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();
		ConnectionInfo connInfo = ConnectionInfo.builder().connid("c1").username("u").password("p").build();
		Map options = pool.getConnectionOptions("useSSL=false;"
				+ ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES + "=5;" + ConnectionContants.OPTION_TRANSACTION_ISOLATION + "=SERIALIZABLE");

		Properties properties = pool.setConnectionOption(connInfo, options);

		assertEquals("false", properties.getProperty("useSSL"));
		assertNull(properties.getProperty(ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES));
		assertNull(properties.getProperty(ConnectionContants.OPTION_TRANSACTION_ISOLATION));
		assertEquals("u", properties.getProperty("user"));
	}

	@Test
	void getConnectionOptionsDefaultsValuelessKeyToEmptyString() {
		ConnectionDBCP2 pool = new ConnectionDBCP2();

		Map options = pool.getConnectionOptions("flagOnly");

		assertEquals("", options.get("flagOnly"));
	}
}
