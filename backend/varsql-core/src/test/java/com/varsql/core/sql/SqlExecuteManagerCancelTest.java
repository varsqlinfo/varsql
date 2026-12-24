package com.varsql.core.sql;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.Statement;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;

/**
 * 실행 취소: statement.cancel() 이 듣지 않으면 커넥션을 끊어 실행 스레드를 빠져나오게 한다.
 * 드라이버 대신 흉내 객체를 쓴다(취소가 듣지 않는 DB 를 실제로 만들 수 없다).
 */
class SqlExecuteManagerCancelTest {

	private final SqlExecuteManager manager = SqlExecuteManager.getInstance();

	@BeforeEach
	void shortWait() {
		manager.setWaitMillis(300, 300);
	}

	@AfterEach
	void restoreWait() {
		manager.setWaitMillis(3000, 3000);
	}

	/** 실행 중인 SQL 흉내. release 가 풀릴 때까지 '실행' 하다가 실행 목록에서 빠진다 */
	private static class Running {
		final String requid = "t-" + UUID.randomUUID();
		final CountDownLatch release = new CountDownLatch(1);
		final CountDownLatch finished = new CountDownLatch(1);
		final AtomicInteger cancelCalls = new AtomicInteger();
		final AtomicInteger abortCalls = new AtomicInteger();
		Runnable onCancel = () -> {};
		Runnable onAbort = () -> {};

		Statement statement() {
			return (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Statement.class }, (proxy, method, args) -> {
				switch (method.getName()) {
				case "cancel":
					cancelCalls.incrementAndGet();
					onCancel.run();
					return null;
				case "isClosed":
					return false;
				case "toString":
					return "fake-statement";
				default:
					return null;
				}
			});
		}

		Connection connection() {
			return (Connection) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Connection.class }, (proxy, method, args) -> {
				switch (method.getName()) {
				case "abort":
					abortCalls.incrementAndGet();
					onAbort.run();
					return null;
				case "isClosed":
					return false;
				default:
					return null;
				}
			});
		}

		void start(SqlExecuteManager manager) throws InterruptedException {
			CountDownLatch registered = new CountDownLatch(1);
			Thread thread = new Thread(() -> {
				SqlExecuteBean seb = SqlExecuteBean.builder().reqUid(requid).ip("test").build();
				manager.addStatementInfo(seb, ExecuteStatementInfo.builder().conn(connection()).build());
				manager.addStatementInfo(seb, ExecuteStatementInfo.builder().statement(statement()).sql("select 1").build());
				registered.countDown();
				try {
					release.await();
				} catch (InterruptedException e) {
					// 테스트 종료
				} finally {
					manager.removeStatementInfo(requid);
					finished.countDown();
				}
			}, "fake-sql-" + requid);
			thread.setDaemon(true);
			thread.start();
			assertTrue(registered.await(5, TimeUnit.SECONDS));
		}
	}

	@Test
	void cancelThatWorksDoesNotAbortConnection() throws Exception {
		Running run = new Running();
		run.onCancel = run.release::countDown;
		run.start(manager);

		manager.cancelStatementInfo(run.requid);

		assertTrue(run.finished.await(5, TimeUnit.SECONDS));
		assertEquals(1, run.cancelCalls.get());
		assertEquals(0, run.abortCalls.get(), "취소가 들으면 커넥션은 끊지 않는다");
		assertNull(manager.getStatementInfo(run.requid));
	}

	@Test
	void abortsConnectionWhenCancelDoesNotStopExecution() throws Exception {
		Running run = new Running();
		run.onAbort = run.release::countDown;	// 커넥션이 끊겨야 실행 스레드가 빠져나온다
		run.start(manager);

		manager.cancelStatementInfo(run.requid);

		assertTrue(run.finished.await(5, TimeUnit.SECONDS));
		assertEquals(1, run.cancelCalls.get());
		assertEquals(1, run.abortCalls.get());
		assertNull(manager.getStatementInfo(run.requid));
	}

	@Test
	void keepsEntryWhenExecutionNeverStops() throws Exception {
		Running run = new Running();
		run.start(manager);

		try {
			manager.cancelStatementInfo(run.requid);

			assertEquals(1, run.abortCalls.get());
			assertNotNull(manager.getStatementInfo(run.requid), "끝나지 않은 실행은 목록에 남아 다시 취소할 수 있어야 한다");
		} finally {
			run.release.countDown();
			assertTrue(run.finished.await(5, TimeUnit.SECONDS));
		}
	}

	@Test
	void hangingCancelDoesNotBlockRequestOrOtherExecutions() throws Exception {
		CountDownLatch never = new CountDownLatch(1);
		Running run = new Running();
		run.onCancel = () -> {
			try {
				never.await();	// 드라이버의 cancel() 이 돌아오지 않는 경우
			} catch (InterruptedException e) {
				// 테스트 종료
			}
		};
		run.onAbort = run.release::countDown;
		run.start(manager);

		long start = System.currentTimeMillis();
		Thread canceller = new Thread(() -> manager.cancelStatementInfo(run.requid));
		canceller.start();

		// 취소가 멈춰 있는 동안에도 다른 실행은 등록된다(관리자 전체 잠금을 잡지 않는다)
		Running other = new Running();
		other.onCancel = other.release::countDown;
		other.start(manager);

		canceller.join(5000);
		assertFalse(canceller.isAlive());
		assertTrue(System.currentTimeMillis() - start < 4000);
		assertTrue(run.finished.await(5, TimeUnit.SECONDS));
		assertEquals(1, run.abortCalls.get());

		manager.cancelStatementInfo(other.requid);
		assertTrue(other.finished.await(5, TimeUnit.SECONDS));
		never.countDown();
	}

	@Test
	void cancelsSeveralTogetherWithinOneWait() throws Exception {
		Running a = new Running();
		Running b = new Running();
		a.onAbort = a.release::countDown;
		b.onAbort = b.release::countDown;
		a.start(manager);
		b.start(manager);

		long start = System.currentTimeMillis();
		manager.cancelStatements(Arrays.asList(a.requid, b.requid, "없는-요청"));

		assertTrue(a.finished.await(5, TimeUnit.SECONDS));
		assertTrue(b.finished.await(5, TimeUnit.SECONDS));
		assertTrue(System.currentTimeMillis() - start < 1500, "건수만큼 기다리지 않는다");
	}
}
