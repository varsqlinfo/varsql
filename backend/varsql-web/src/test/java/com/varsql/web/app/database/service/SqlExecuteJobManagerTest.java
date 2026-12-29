package com.varsql.web.app.database.service;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.Proxy;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;

/**
 * SQL 실행 · 결과 분리: 빨리 끝나면 한 번에, 오래 걸리면 결과 요청으로 받는다.
 * 결과는 실행한 사용자만 받고, 화면이 묻지 않는 실행은 감시가 취소한다.
 */
class SqlExecuteJobManagerTest {

	private final SqlExecuteJobManager jobs = new SqlExecuteJobManager();

	private final String requid = "j-" + UUID.randomUUID();

	private final CountDownLatch release = new CountDownLatch(1);

	@BeforeEach
	void shortWait() {
		jobs.setMillis(100, 100, 300);
	}

	@AfterEach
	void clean() {
		release.countDown();
		jobs.stop();
		SecurityContextHolder.clearContext();
		SqlExecuteManager.getInstance().removeStatementInfo(requid);
	}

	private static boolean running(ResponseResult<?> result) {
		return result.getBody() instanceof ItemResponse<?> item && item.getItem() instanceof Map<?, ?> map && SqlExecuteJobManager.STATUS_RUNNING.equals(map.get("jobStatus"));
	}

	private ResponseResult<?> waitResult(String owner) throws Exception {
		for (int i = 0; i < 50; i++) {
			ResponseResult<?> result = jobs.result(requid, owner);
			if (!running(result)) return result;
		}
		return fail("결과가 오지 않았다");
	}

	@Test
	void fastExecutionReturnsResultAtOnce() throws Exception {
		ResponseResult<?> expected = ResponseResult.list(Arrays.asList("row"));

		ResponseResult<?> result = jobs.start(requid, "user1", () -> expected);

		assertSame(expected, result);
		assertEquals(0, jobs.size(), "끝난 실행은 남지 않는다");
	}

	@Test
	void slowExecutionIsFetchedByResultRequest() throws Exception {
		ResponseResult<?> expected = ResponseResult.list(Arrays.asList("row"));

		ResponseResult<?> first = jobs.start(requid, "user1", () -> {
			release.await();
			return expected;
		});
		assertTrue(running(first), "기다리는 시간 안에 끝나지 않으면 실행 중으로 답한다");
		assertTrue(running(jobs.result(requid, "user1")));

		release.countDown();

		assertSame(expected, waitResult("user1"));
		assertEquals(0, jobs.size());
	}

	@Test
	void onlyOwnerGetsResult() throws Exception {
		ResponseResult<?> expected = ResponseResult.list(Arrays.asList("secret"));
		jobs.start(requid, "user1", () -> {
			release.await();
			return expected;
		});
		release.countDown();
		Thread.sleep(50);

		ResponseResult<?> other = jobs.result(requid, "user2");
		assertEquals(VarsqlAppCode.EC_SQL_EXECUTOR, other.getHeader().getResultCode(), "다른 사용자는 결과를 받지 못한다");
		assertEquals(VarsqlAppCode.EC_SQL_EXECUTOR, jobs.result(requid, null).getHeader().getResultCode());

		assertSame(expected, waitResult("user1"), "다른 사용자의 요청이 결과를 없애지 않는다");
		assertEquals(VarsqlAppCode.EC_SQL_EXECUTOR, jobs.result(requid, "user1").getHeader().getResultCode(), "가져간 결과는 다시 받을 수 없다");
	}

	@Test
	void sameRequestIdIsRejectedWhileRunning() throws Exception {
		jobs.start(requid, "user1", () -> {
			release.await();
			return ResponseResult.ok();
		});
		AtomicInteger called = new AtomicInteger();

		ResponseResult<?> second = jobs.start(requid, "user2", () -> {
			called.incrementAndGet();
			return ResponseResult.ok();
		});

		assertEquals(VarsqlAppCode.EC_SQL_EXECUTOR, second.getHeader().getResultCode());
		assertEquals(0, called.get(), "같은 요청 ID 로는 실행하지 않는다");
	}

	@Test
	void loginUserIsPassedToExecutionThread() throws Exception {
		SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("user1", "pw"));
		AtomicReference<Object> seen = new AtomicReference<Object>();

		jobs.start(requid, "user1", () -> {
			seen.set(SecurityContextHolder.getContext().getAuthentication().getPrincipal());
			return ResponseResult.ok();
		});

		assertEquals("user1", seen.get());
	}

	@Test
	void executionErrorIsThrownToRequest() {
		IllegalStateException error = assertThrows(IllegalStateException.class, () -> jobs.start(requid, "user1", () -> {
			throw new IllegalStateException("boom");
		}));

		assertEquals("boom", error.getMessage());
		assertEquals(0, jobs.size());
	}

	@Test
	void abandonedExecutionIsCancelledByWatcher() throws Exception {
		AtomicInteger cancelCalls = new AtomicInteger();
		// cancel 이 불리면 실행이 풀려 끝난다
		Statement statement = (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Statement.class }, (proxy, method, args) -> {
			switch (method.getName()) {
			case "cancel":
				cancelCalls.incrementAndGet();
				release.countDown();
				return null;
			case "isClosed":
				return false;
			case "toString":
				return "fake-statement";
			default:
				return null;
			}
		});
		CountDownLatch finished = new CountDownLatch(1);

		ResponseResult<?> first = jobs.start(requid, "user1", () -> {
			SqlExecuteManager manager = SqlExecuteManager.getInstance();
			manager.addStatementInfo(SqlExecuteBean.builder().reqUid(requid).ip("test").owner("user1").build(), ExecuteStatementInfo.builder().statement(statement).sql("select 1").build());
			try {
				release.await();
				return ResponseResult.ok();
			} finally {
				manager.removeStatementInfo(requid);
				finished.countDown();
			}
		});
		assertTrue(running(first));

		// 화면이 계속 물어보는 동안은 취소하지 않는다
		jobs.result(requid, "user1");
		jobs.watch();
		assertEquals(0, cancelCalls.get());

		// 묻지 않고 기준 시간이 지나면 취소한다
		Thread.sleep(400);
		jobs.watch();

		assertTrue(finished.await(5, TimeUnit.SECONDS), "버려진 실행은 취소되어 끝난다");
		assertEquals(1, cancelCalls.get());

		// 끝난 뒤에는 결과도 버린다
		jobs.watch();
		assertEquals(0, jobs.size());
	}

	@Test
	void cancelIsNotRetriedForever() throws Exception {
		AtomicInteger cancelCalls = new AtomicInteger();
		// cancel 이 듣지 않는 DB
		Statement statement = (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Statement.class }, (proxy, method, args) -> {
			switch (method.getName()) {
			case "cancel":
				cancelCalls.incrementAndGet();
				return null;
			case "isClosed":
				return false;
			case "toString":
				return "fake-statement";
			default:
				return null;
			}
		});
		SqlExecuteManager manager = SqlExecuteManager.getInstance();
		CountDownLatch registered = new CountDownLatch(1);

		jobs.start(requid, "user1", () -> {
			manager.addStatementInfo(SqlExecuteBean.builder().reqUid(requid).ip("test").owner("user1").build(), ExecuteStatementInfo.builder().statement(statement).sql("select 1").build());
			registered.countDown();
			try {
				release.await();
				return ResponseResult.ok();
			} finally {
				manager.removeStatementInfo(requid);
			}
		});
		assertTrue(registered.await(5, TimeUnit.SECONDS));

		Thread.sleep(400);
		for (int i = 0; i < SqlExecuteJobManager.MAX_CANCEL_ATTEMPTS + 3; i++) {
			jobs.watch();
		}

		assertEquals(SqlExecuteJobManager.MAX_CANCEL_ATTEMPTS, cancelCalls.get(), "취소가 듣지 않으면 정해진 횟수만 시도한다");
		assertEquals(1, jobs.size(), "실행이 끝날 때까지는 남겨 둔다");

		// 실행이 끝나면 결과를 버린다
		release.countDown();
		Thread.sleep(200);
		jobs.watch();
		assertEquals(0, jobs.size());
	}

	@Test
	void unfetchedResultIsDropped() throws Exception {
		jobs.start(requid, "user1", () -> {
			release.await();
			return ResponseResult.ok();
		});
		release.countDown();

		Thread.sleep(400);
		jobs.watch();

		assertEquals(0, jobs.size(), "가져가지 않은 결과는 기준 시간 뒤에 버린다");
	}
}
