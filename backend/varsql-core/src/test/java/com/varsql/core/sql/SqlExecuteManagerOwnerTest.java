package com.varsql.core.sql;

import static org.junit.jupiter.api.Assertions.*;

import java.lang.reflect.Proxy;
import java.sql.Statement;
import java.util.Arrays;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;

/**
 * 실행 취소의 주인 확인: 사용자 화면의 취소는 자기가 실행한 것만 취소한다.
 */
class SqlExecuteManagerOwnerTest {

	private final SqlExecuteManager manager = SqlExecuteManager.getInstance();

	private final String requid = "o-" + UUID.randomUUID();

	private final AtomicInteger cancelCalls = new AtomicInteger();

	@BeforeEach
	void shortWait() {
		manager.setWaitMillis(100, 100);
	}

	@AfterEach
	void clean() {
		manager.removeStatementInfo(requid);
		manager.setWaitMillis(3000, 3000);
	}

	/** cancel 이 불리면 실행이 끝난 것처럼 실행 목록에서 빠진다 */
	private Statement statement() {
		return (Statement) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Statement.class }, (proxy, method, args) -> {
			switch (method.getName()) {
			case "cancel":
				cancelCalls.incrementAndGet();
				manager.removeStatementInfo(requid);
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

	private void register(String owner) {
		SqlExecuteBean seb = SqlExecuteBean.builder().reqUid(requid).ip("test").owner(owner).build();
		manager.addStatementInfo(seb, ExecuteStatementInfo.builder().statement(statement()).sql("select 1").build());
	}

	@Test
	void otherUserCannotCancel() {
		register("user1");

		manager.cancelStatements(Arrays.asList(requid), "user2");

		assertEquals(0, cancelCalls.get());
		assertNotNull(manager.getStatementInfo(requid), "다른 사용자의 취소 요청으로는 실행이 멈추지 않는다");
	}

	@Test
	void ownerCanCancel() {
		register("user1");

		manager.cancelStatements(Arrays.asList(requid), "user1");

		assertEquals(1, cancelCalls.get());
		assertNull(manager.getStatementInfo(requid));
	}

	@Test
	void executionWithoutOwnerIsNotCancelledByUser() {
		register(null);

		manager.cancelStatements(Arrays.asList(requid), "user1");
		manager.cancelStatements(Arrays.asList(requid), null);

		assertEquals(0, cancelCalls.get(), "주인 정보가 없는 실행(배치 등)은 사용자 화면에서 취소하지 못한다");

		// 매니저 화면의 취소(주인을 가리지 않는다)
		manager.cancelStatements(Arrays.asList(requid));
		assertEquals(1, cancelCalls.get());
	}

	@Test
	void sameRequestIdOfOtherUserIsRejected() {
		register("user1");

		assertThrows(IllegalStateException.class, () -> register("user2"), "남이 실행 중인 요청 ID 로는 실행을 더하지 못한다");

		// 같은 사용자의 다음 문장은 더할 수 있다
		assertDoesNotThrow(() -> register("user1"));
	}

	@Test
	void otherUserCannotRemoveRunningExecution() {
		register("user1");

		// 거절된 쪽이 끝나면서 부르는 정리로는 주인의 실행 정보가 지워지지 않는다
		assertTrue(manager.isRunningByOther(requid, "user2"));
		manager.removeStatementInfoOf(requid, "user2");
		manager.removeStatementInfoOf(requid, null);
		assertNotNull(manager.getStatementInfo(requid));

		assertFalse(manager.isRunningByOther(requid, "user1"));
		manager.removeStatementInfoOf(requid, "user1");
		assertNull(manager.getStatementInfo(requid));
	}
}
