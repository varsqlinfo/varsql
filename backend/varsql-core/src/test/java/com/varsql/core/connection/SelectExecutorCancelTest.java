package com.varsql.core.connection;

import static org.junit.jupiter.api.Assertions.*;

import java.io.File;
import java.lang.reflect.Field;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import com.daracl.common.app.beans.FileInfo;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;
import com.varsql.core.sql.executor.SelectExecutor;

/**
 * SelectExecutor(데이터 내보내기 · 백업 · Mig 의 조회) 실행 취소.
 * 요청 ID 를 넘기지 않아도 실행 목록에 올라가고(커넥션 + statement), 목록에서 취소할 수 있어야 한다. 실제 풀 + H2 메모리 DB.
 */
class SelectExecutorCancelTest {

	private static final String CONNID = "selcancel" + System.nanoTime();
	private static final String URL = "jdbc:h2:mem:" + CONNID + ";DB_CLOSE_DELAY=-1";

	/** 취소하지 않으면 끝나지 않는 조회 */
	private static final String SLOW_SQL = "select count(*) from system_range(1, 200000) a, system_range(1, 200000) b";

	private static Connection keepAlive;
	private static Field daoField;
	private static Object originalDao;

	@BeforeAll
	static void setUp() throws Exception {
		keepAlive = DriverManager.getConnection(URL, "sa", "");

		File jar = new File(Class.forName("org.h2.Driver").getProtectionDomain().getCodeSource().getLocation().toURI());
		FileInfo fileInfo = new FileInfo();
		fileInfo.setName(jar.getName());
		fileInfo.setPath(jar.getAbsolutePath());
		fileInfo.setExt("jar");
		List<FileInfo> driverFiles = new ArrayList<>(List.of(fileInfo));

		daoField = ConnectionInfoManager.class.getDeclaredField("connectionInfoDao");
		daoField.setAccessible(true);
		originalDao = daoField.get(ConnectionInfoManager.getInstance());
		daoField.set(ConnectionInfoManager.getInstance(), (ConnectionInfoDao) connid -> ConnectionInfo.builder()
				.connid(connid).aliasName(connid).type("h2")
				.url(URL).username("sa").password("")
				.maxActive(2).minIdle(0).maxIdle(2).maxWait(2000).connectionTimeOut(5).validationQuery("SELECT 1")
				.enableConnectionPool(true).exportCount(1000).maxSelectCount(1000)
				.jdbcDriverInfo(JDBCDriverInfo.builder().providerId("selCancelTest").driverId("h2").driverClass("org.h2.Driver").driverFiles(driverFiles).build())
				.build());
	}

	@AfterAll
	static void tearDown() throws Exception {
		daoField.set(ConnectionInfoManager.getInstance(), originalDao);
		keepAlive.close();
	}

	private static SqlStatementInfo statement(String requid) {
		SqlStatementInfo info = new SqlStatementInfo();
		info.setDatabaseInfo(DatabaseInfo.builder().vconnid(CONNID).type("h2").name(CONNID).basetableYn("Y").lazyLoad("N").version("1").schemaViewYn("Y").maxSelectCount(-1).build());
		info.setSchema("PUBLIC");
		info.setSqlParam("{}");
		info.setSql(SLOW_SQL);
		info.setRequid$$(requid);
		return info;
	}

	/** 실행 목록에서 이 테스트의 조회를 찾는다(요청 ID 를 모르는 경우 sql 로) */
	@SuppressWarnings("unchecked")
	private static SqlExecuteBean findRunning() throws InterruptedException {
		long end = System.currentTimeMillis() + 10_000;
		while (System.currentTimeMillis() < end) {
			for (SqlExecuteBean seb : (List<SqlExecuteBean>) SqlExecuteManager.getInstance().allExecuteStatements()) {
				List<ExecuteStatementInfo> statements = seb.getExecuteStatements() == null ? List.of() : new ArrayList<>(seb.getExecuteStatements());
				if (statements.stream().anyMatch(item -> SLOW_SQL.equals(item.getSql()))) return seb;
			}
			Thread.sleep(50);
		}
		return null;
	}

	private void runAndCancel(String requid) throws Exception {
		CompletableFuture<JobExecuteResult> running = CompletableFuture.supplyAsync(() -> {
			try {
				return new SelectExecutor().execute(statement(requid));
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		});

		SqlExecuteBean seb = findRunning();
		assertNotNull(seb, "실행 목록에 올라가야 한다");
		if (requid != null) assertEquals(requid, seb.getReqUid());
		assertNotNull(seb.getReqUid());

		List<ExecuteStatementInfo> statements = new ArrayList<>(seb.getExecuteStatements());
		assertTrue(statements.stream().anyMatch(item -> item.getConn() != null), "커넥션이 등록돼야 한다(취소가 듣지 않을 때 끊는 대상)");
		assertTrue(statements.stream().anyMatch(item -> item.getStatement() != null), "statement 가 등록돼야 한다");

		SqlExecuteManager.getInstance().cancelStatementInfo(seb.getReqUid());

		JobExecuteResult result = running.get(15, TimeUnit.SECONDS);
		assertEquals(VarsqlAppCode.EC_SQL_EXECUTOR, result.getResultCode(), "취소된 조회는 오류로 끝난다");
		assertNull(SqlExecuteManager.getInstance().getStatementInfo(seb.getReqUid()), "끝난 실행은 목록에서 빠진다");

		// 커넥션은 풀로 돌아가 다음 조회에 쓸 수 있다
		try (Connection conn = ConnectionFactory.getInstance().getConnection(CONNID)) {
			assertFalse(conn.isClosed());
		}
	}

	@Test
	void cancelsSelectStartedWithoutRequestId() throws Exception {
		runAndCancel(null);
	}

	@Test
	void cancelsSelectStartedWithRequestId() throws Exception {
		runAndCancel("req-" + System.nanoTime());
	}
}
