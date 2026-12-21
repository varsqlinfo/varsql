package com.varsql.core.connection;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotSame;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.File;
import java.lang.reflect.Field;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import org.apache.commons.dbcp2.PoolingDriver;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.daracl.common.app.beans.FileInfo;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.connection.pool.PoolStatus;
import com.varsql.core.exception.ConnectionFactoryException;

/**
 * DB 설정 저장 뒤 접속 정보 다시 읽기(getConnectionInfo(connid, true))와 커넥션 풀 동시성.
 *
 * <ul>
 *   <li>ConnectionInfoManager 의 DAO 를 connid 별로 H2 메모리 DB 접속 정보를 주는 DAO 로 바꾸고, 끝나면 되돌린다.</li>
 *   <li>DAO 가 가리키는 DB 를 바꾸면 "관리자가 DB 설정을 바꾼 것"과 같다. 커넥션의 URL 로 어느 설정으로 접속했는지 확인한다.</li>
 *   <li>종료한 connid 는 싱글톤에 남으므로 테스트마다 다른 connid 를 쓴다.</li>
 * </ul>
 */
class ConnectionFactoryReloadTest {

	/** connid → 접속할 H2 DB 이름(없으면 DAO 가 실패 = 잘못된 설정) */
	private static final Map<String, String> TARGETS = new ConcurrentHashMap<>();

	/** connid → DAO 를 부른 횟수(접속 정보를 읽은 횟수) */
	private static final Map<String, AtomicInteger> DAO_CALLS = new ConcurrentHashMap<>();

	private static final List<Connection> KEEP_ALIVE = new ArrayList<>();

	private static Field daoField;
	private static Object originalDao;

	@BeforeAll
	static void setUp() throws Exception {
		// 메모리 DB 가 테스트 동안 사라지지 않게 하나씩 열어 둔다
		for (String db : List.of("reloadA", "reloadB")) {
			KEEP_ALIVE.add(DriverManager.getConnection(url(db), "sa", ""));
		}

		daoField = ConnectionInfoManager.class.getDeclaredField("connectionInfoDao");
		daoField.setAccessible(true);
		originalDao = daoField.get(ConnectionInfoManager.getInstance());
		daoField.set(ConnectionInfoManager.getInstance(), (ConnectionInfoDao) connid -> {
			DAO_CALLS.computeIfAbsent(connid, k -> new AtomicInteger()).incrementAndGet();
			String db = TARGETS.get(connid);
			if (db == null) {
				throw new IllegalStateException("invalid connection setting : " + connid);
			}
			return info(connid, db);
		});
	}

	@AfterAll
	static void tearDown() throws Exception {
		daoField.set(ConnectionInfoManager.getInstance(), originalDao);
		for (Connection conn : KEEP_ALIVE) {
			conn.close();
		}
	}

	private static String url(String db) {
		return "jdbc:h2:mem:" + db + ";DB_CLOSE_DELAY=-1";
	}

	private static ConnectionInfo info(String connid, String db) {
		return ConnectionInfo.builder()
				.connid(connid).aliasName(connid).type("h2")
				.url(url(db)).username("sa").password("")
				.maxActive(4).minIdle(0).maxIdle(2).maxWait(2000).connectionTimeOut(5).validationQuery("SELECT 1")
				.enableConnectionPool(true).exportCount(1000).maxSelectCount(1000)
				.jdbcDriverInfo(JDBCDriverInfo.builder().providerId("reloadTest").driverId("h2").driverClass("org.h2.Driver").driverFiles(h2Driver()).build())
				.build();
	}

	/** 클래스패스의 H2 jar(풀 / 접속 정보 확인용 드라이버를 이 파일로 올린다) */
	private static List<FileInfo> h2Driver() {
		try {
			File jar = new File(Class.forName("org.h2.Driver").getProtectionDomain().getCodeSource().getLocation().toURI());
			FileInfo fileInfo = new FileInfo();
			fileInfo.setName(jar.getName());
			fileInfo.setPath(jar.getAbsolutePath());
			fileInfo.setExt("jar");
			return new ArrayList<>(List.of(fileInfo));
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	/** 지금 풀에서 받은 커넥션이 가리키는 DB URL */
	private static String connectedUrl(String connid) throws Exception {
		try (Connection conn = ConnectionFactory.getInstance().getConnection(connid)) {
			return conn.getMetaData().getURL();
		}
	}

	private static boolean poolRegistered(String connid) throws Exception {
		PoolingDriver driver = (PoolingDriver) DriverManager.getDriver("jdbc:apache:commons:dbcp:");
		return Arrays.asList(driver.getPoolNames()).contains(connid);
	}

	private static int daoCalls(String connid) {
		AtomicInteger count = DAO_CALLS.get(connid);
		return count == null ? 0 : count.get();
	}

	@SuppressWarnings("unchecked")
	private static Object lockOf(String connid) throws Exception {
		Field field = ConnectionFactory.class.getDeclaredField("poolLocks");
		field.setAccessible(true);
		return ((Map<String, Object>) field.get(ConnectionFactory.getInstance())).get(connid);
	}

	/* =========================================================
	 * DB 설정 저장 뒤 다시 읽기
	 * ========================================================= */

	/** 설정을 바꾸고 reload 하면 옛 풀을 닫고, 다음 커넥션부터 새 설정으로 접속한다(예전에는 재시작 전까지 옛 설정) */
	@Test
	void reloadAppliesChangedSettingToNextConnection() throws Exception {
		String connid = "reloadApply";
		TARGETS.put(connid, "reloadA");

		assertTrue(connectedUrl(connid).contains("reloadA"));
		ConnectionInfo oldInfo = ConnectionInfoManager.getInstance().getCachedConnectionInfo(connid);
		assertTrue(oldInfo.isCreateConnectionPool());
		assertEquals(1, daoCalls(connid));

		// 관리자가 DB 설정을 바꿔 저장(AdminDbMgmtServiceImpl 이 getConnectionInfo(connid, true) 를 부른다)
		TARGETS.put(connid, "reloadB");
		ConnectionInfo reloaded = ConnectionInfoManager.getInstance().getConnectionInfo(connid, true);

		assertEquals(2, daoCalls(connid), "DAO 에서 다시 읽는다");
		assertNotSame(oldInfo, reloaded);
		assertTrue(reloaded.getUrl().contains("reloadB"));
		assertFalse(oldInfo.isCreateConnectionPool(), "옛 접속 정보의 풀 표시는 내린다");
		assertFalse(poolRegistered(connid), "옛 설정의 풀은 닫는다");
		assertEquals(PoolStatus.STOP, ConnectionFactory.getInstance().getStatus(connid));

		// 새 풀은 다음 요청 때 새 설정으로 만든다
		assertTrue(connectedUrl(connid).contains("reloadB"));
		assertTrue(poolRegistered(connid));
		assertEquals(PoolStatus.START, ConnectionFactory.getInstance().getStatus(connid));
		assertEquals(2, daoCalls(connid), "다음 요청은 캐시한 새 접속 정보를 쓴다");

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** reload 값이 false 면 예전처럼 캐시한 접속 정보를 그대로 쓴다 */
	@Test
	void getConnectionInfoWithoutReloadUsesCache() throws Exception {
		String connid = "reloadCache";
		TARGETS.put(connid, "reloadA");

		assertTrue(connectedUrl(connid).contains("reloadA"));
		ConnectionInfo cached = ConnectionInfoManager.getInstance().getConnectionInfo(connid);

		TARGETS.put(connid, "reloadB");
		assertSame(cached, ConnectionInfoManager.getInstance().getConnectionInfo(connid, false));
		assertTrue(connectedUrl(connid).contains("reloadA"));
		assertEquals(1, daoCalls(connid));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** 잘못된 설정으로 reload 하면 예외를 던지고 캐시를 비워 둔다. 설정을 고치면 다음 요청에서 다시 읽어 접속한다 */
	@Test
	void reloadFailureClearsCacheAndRecoversAfterFix() throws Exception {
		String connid = "reloadFail";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));

		TARGETS.remove(connid);
		assertThrows(ConnectionFactoryException.class, () -> ConnectionInfoManager.getInstance().getConnectionInfo(connid, true));

		assertNull(ConnectionInfoManager.getInstance().getCachedConnectionInfo(connid), "옛 설정을 캐시에 남기지 않는다");
		assertFalse(poolRegistered(connid), "옛 설정의 풀로 접속하지 않는다");
		assertThrows(ConnectionFactoryException.class, () -> connectedUrl(connid));

		TARGETS.put(connid, "reloadB");
		assertTrue(connectedUrl(connid).contains("reloadB"));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** 종료(poolShutdown)한 connid 는 reload 해도 종료 표시가 그대로다. resetConnectionPool 로 다시 쓴다 */
	@Test
	void reloadKeepsShutdownStateUntilReset() throws Exception {
		String connid = "reloadShutdown";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));

		ConnectionFactory.getInstance().poolShutdown(connid);
		TARGETS.put(connid, "reloadB");
		ConnectionInfoManager.getInstance().getConnectionInfo(connid, true);

		assertEquals(PoolStatus.SHUTDOWN, ConnectionFactory.getInstance().getStatus(connid));
		assertThrows(ConnectionFactoryException.class, () -> ConnectionFactory.getInstance().getConnection(connid));

		ConnectionFactory.getInstance().resetConnectionPool(connid);
		assertTrue(connectedUrl(connid).contains("reloadB"));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** 커넥션을 계속 받는 중에 reload 해도 실패하는 요청 없이 새 설정으로 넘어간다 */
	@Test
	void reloadWhileBorrowingSwitchesWithoutErrors() throws Exception {
		String connid = "reloadBusy";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));

		int threads = 8;
		ExecutorService executor = Executors.newFixedThreadPool(threads);
		AtomicBoolean running = new AtomicBoolean(true);
		AtomicInteger borrowed = new AtomicInteger();
		List<Throwable> errors = new java.util.concurrent.CopyOnWriteArrayList<>();
		try {
			List<Future<?>> futures = new ArrayList<>();
			for (int t = 0; t < threads; t++) {
				futures.add(executor.submit(() -> {
					while (running.get()) {
						try (Connection conn = ConnectionFactory.getInstance().getConnection(connid)) {
							conn.createStatement().execute("SELECT 1");
							borrowed.incrementAndGet();
						} catch (Throwable e) {
							errors.add(e);
						}
					}
				}));
			}

			Thread.sleep(200);
			TARGETS.put(connid, "reloadB");
			ConnectionInfoManager.getInstance().getConnectionInfo(connid, true);
			Thread.sleep(300);
			running.set(false);
			for (Future<?> future : futures) {
				future.get(30, TimeUnit.SECONDS);
			}
		} finally {
			running.set(false);
			executor.shutdownNow();
		}

		// 닫히는 풀에서 막 받던 커넥션이 실패할 수는 있지만 연결 거부 외의 오류는 없어야 하고, 대부분 성공해야 한다
		for (Throwable e : errors) {
			assertTrue(e instanceof ConnectionFactoryException || e instanceof java.sql.SQLException, "unexpected : " + e);
		}
		assertTrue(borrowed.get() > errors.size() * 10, "borrowed=" + borrowed.get() + ", errors=" + errors.size());
		assertTrue(connectedUrl(connid).contains("reloadB"));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/* =========================================================
	 * 커넥션 풀 동시성
	 * ========================================================= */

	/** 처음 동시 요청에서도 접속 정보는 한 번만 읽고 풀은 하나다. 이후 요청은 잠금 없는 빠른 경로로 받는다 */
	@Test
	void concurrentFirstBorrowersCreateOnePool() throws Exception {
		String connid = "poolConcurrent";
		TARGETS.put(connid, "reloadA");

		int threads = 16;
		int loops = 200;
		ExecutorService executor = Executors.newFixedThreadPool(threads);
		try {
			CountDownLatch go = new CountDownLatch(1);
			List<Future<Integer>> futures = new ArrayList<>();
			for (int t = 0; t < threads; t++) {
				futures.add(executor.submit(() -> {
					go.await();
					int ok = 0;
					for (int i = 0; i < loops; i++) {
						try (Connection conn = ConnectionFactory.getInstance().getConnection(connid)) {
							assertTrue(conn.isValid(1));
							ok++;
						}
					}
					return ok;
				}));
			}
			go.countDown();
			int total = 0;
			for (Future<Integer> future : futures) {
				total += future.get(60, TimeUnit.SECONDS);
			}
			assertEquals(threads * loops, total);
		} finally {
			executor.shutdownNow();
		}

		assertEquals(1, daoCalls(connid), "접속 정보는 한 번만 읽는다");
		assertEquals(PoolStatus.START, ConnectionFactory.getInstance().getStatus(connid));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** 종료 뒤에는 접속 정보를 다시 읽거나 풀을 만들지 않고 바로 거부한다 */
	@Test
	void shutdownRefusesWithoutReloadingOrCreatingPool() throws Exception {
		String connid = "poolShutdownRefuse";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));
		ConnectionInfo info = ConnectionInfoManager.getInstance().getCachedConnectionInfo(connid);

		ConnectionFactory.getInstance().poolShutdown(connid);
		assertFalse(info.isCreateConnectionPool(), "풀을 닫기 전에 표시를 내린다");
		assertFalse(poolRegistered(connid));

		int callsAfterShutdown = daoCalls(connid);
		for (int i = 0; i < 3; i++) {
			assertThrows(ConnectionFactoryException.class, () -> ConnectionFactory.getInstance().getConnection(connid));
		}
		assertEquals(callsAfterShutdown, daoCalls(connid), "종료한 connid 는 접속 정보를 다시 읽지 않는다");
		assertFalse(poolRegistered(connid), "종료한 connid 는 풀을 다시 만들지 않는다");

		ConnectionFactory.getInstance().resetConnectionPool(connid);
		assertTrue(connectedUrl(connid).contains("reloadA"));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** poolShutdown 은 잠금 객체를 지우지 않는다(지우면 기다리던 요청과 새 요청이 다른 잠금으로 같은 connid 풀을 동시에 만든다) */
	@Test
	void shutdownKeepsConnidLock() throws Exception {
		String connid = "poolLockKeep";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));

		Object before = lockOf(connid);
		ConnectionFactory.getInstance().poolShutdown(connid);
		assertSame(before, lockOf(connid));

		ConnectionFactory.getInstance().resetConnectionPool(connid);
		assertSame(before, lockOf(connid));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}

	/** 종료 / 초기화를 반복하는 중에 커넥션을 받아도 연결 거부 외의 오류가 없고, 끝나면 풀 하나로 정상 동작한다 */
	@Test
	void borrowWhileShutdownAndResetRepeat() throws Exception {
		String connid = "poolResetStress";
		TARGETS.put(connid, "reloadA");
		assertTrue(connectedUrl(connid).contains("reloadA"));

		int threads = 8;
		ExecutorService executor = Executors.newFixedThreadPool(threads);
		AtomicBoolean running = new AtomicBoolean(true);
		AtomicInteger borrowed = new AtomicInteger();
		List<Throwable> unexpected = new java.util.concurrent.CopyOnWriteArrayList<>();
		try {
			List<Future<?>> futures = new ArrayList<>();
			for (int t = 0; t < threads; t++) {
				futures.add(executor.submit(() -> {
					while (running.get()) {
						try (Connection conn = ConnectionFactory.getInstance().getConnection(connid)) {
							conn.createStatement().execute("SELECT 1");
							borrowed.incrementAndGet();
						} catch (ConnectionFactoryException | java.sql.SQLException e) {
							// 종료 중이거나 닫히는 풀 : 정상 거부
						} catch (Throwable e) {
							unexpected.add(e);
						}
					}
				}));
			}

			for (int i = 0; i < 20; i++) {
				ConnectionFactory.getInstance().poolShutdown(connid);
				ConnectionFactory.getInstance().resetConnectionPool(connid);
				Thread.sleep(10);
			}
			running.set(false);
			for (Future<?> future : futures) {
				try { future.get(30, TimeUnit.SECONDS); } catch (java.util.concurrent.TimeoutException te) { Thread.getAllStackTraces().forEach((th, st) -> { if (th.getName().startsWith("pool-")) { System.out.println("DUMP " + th.getName() + " " + th.getState()); for (StackTraceElement el : st) System.out.println("    " + el); } }); throw te; }
			}
		} finally {
			running.set(false);
			executor.shutdownNow();
		}

		assertTrue(unexpected.isEmpty(), "unexpected : " + unexpected);
		assertTrue(borrowed.get() > 0);
		assertEquals(PoolStatus.START, ConnectionFactory.getInstance().getStatus(connid));
		assertTrue(poolRegistered(connid));
		assertTrue(connectedUrl(connid).contains("reloadA"));

		ConnectionFactory.getInstance().poolShutdown(connid);
	}
}
