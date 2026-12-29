package com.varsql.core.sql;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.lang.reflect.InvocationHandler;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.sql.Connection;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.apache.commons.dbcp2.DelegatingConnection;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;
import com.varsql.core.sql.util.ConnectionSocketCloser;

/**
 * 실행 취소의 마지막 단계: statement.cancel() 과 Connection.abort() 가 모두 듣지 않으면 커넥션의 물리 소켓을 닫는다.
 * 드라이버 커넥션 흉내 객체가 진짜 소켓을 들고, 실행 스레드는 그 소켓 읽기에 멈춰 있다.
 */
class SqlExecuteManagerSocketCloseTest {

	private final SqlExecuteManager manager = SqlExecuteManager.getInstance();

	private ServerSocket server;

	@BeforeEach
	void setUp() throws IOException {
		manager.setWaitMillis(300, 300);
		server = new ServerSocket(0, 10, InetAddress.getLoopbackAddress());
	}

	@AfterEach
	void tearDown() throws IOException {
		manager.setWaitMillis(3000, 3000);
		server.close();
	}

	/** 드라이버가 소켓을 담아 두는 내부 객체 흉내 */
	private static class NetworkAgent {
		@SuppressWarnings("unused")
		private final Socket socket;

		NetworkAgent(Socket socket) {
			this.socket = socket;
		}
	}

	/** 드라이버 커넥션 흉내. abort 는 듣지 않는다(실행 중인 연결의 잠금에 막힌 드라이버를 대신한다) */
	private static class FakeDriverConnection implements InvocationHandler {
		final AtomicInteger abortCalls = new AtomicInteger();
		final Socket socket;
		@SuppressWarnings("unused")
		private final NetworkAgent agent;
		final Connection conn = (Connection) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { Connection.class }, this);

		FakeDriverConnection(Socket socket) {
			this.socket = socket;
			this.agent = socket == null ? null : new NetworkAgent(socket);
		}

		@Override
		public Object invoke(Object proxy, Method method, Object[] args) {
			switch (method.getName()) {
			case "abort":
				abortCalls.incrementAndGet();
				return null;
			case "isClosed":
				return false;
			default:
				return null;
			}
		}
	}

	private FakeDriverConnection connect() throws IOException {
		Socket socket = new Socket(server.getInetAddress(), server.getLocalPort());
		server.accept();	// 서버 쪽은 아무것도 보내지 않는다(응답 없는 DB)
		return new FakeDriverConnection(socket);
	}

	/** 소켓 읽기에 멈춰 있는 실행 */
	private static class Running {
		final String requid = "s-" + UUID.randomUUID();
		final CountDownLatch finished = new CountDownLatch(1);
		final AtomicReference<String> end = new AtomicReference<String>();

		void start(SqlExecuteManager manager, Connection conn, Socket socket) throws InterruptedException {
			CountDownLatch registered = new CountDownLatch(1);
			Thread thread = new Thread(() -> {
				SqlExecuteBean seb = SqlExecuteBean.builder().reqUid(requid).ip("test").build();
				manager.addStatementInfo(seb, ExecuteStatementInfo.builder().conn(conn).build());
				registered.countDown();
				try {
					end.set("read : " + socket.getInputStream().read());
				} catch (IOException e) {
					end.set("error");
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
	void closesSocketWhenCancelAndAbortDoNotStopExecution() throws Exception {
		FakeDriverConnection conn = connect();
		Running run = new Running();
		run.start(manager, conn.conn, conn.socket);

		manager.cancelStatementInfo(run.requid);

		assertTrue(run.finished.await(5, TimeUnit.SECONDS), "소켓이 닫히면 읽기에 멈춘 실행 스레드가 빠져나온다");
		assertEquals("error", run.end.get());
		assertEquals(1, conn.abortCalls.get(), "소켓 닫기는 커넥션 끊기를 해 본 뒤의 마지막 단계다");
		assertTrue(conn.socket.isClosed());
		assertNull(manager.getStatementInfo(run.requid));
	}

	@Test
	void findsDriverSocketThroughPoolWrapper() throws Exception {
		FakeDriverConnection conn = connect();
		Connection pooled = new DelegatingConnection<Connection>(new DelegatingConnection<Connection>(conn.conn));

		assertTrue(ConnectionSocketCloser.close(pooled));
		assertTrue(conn.socket.isClosed());
	}

	@Test
	void closesOnlyTheSocketOfThatConnection() throws Exception {
		FakeDriverConnection target = connect();
		FakeDriverConnection other = connect();

		assertTrue(ConnectionSocketCloser.close(target.conn));

		assertTrue(target.socket.isClosed());
		assertFalse(other.socket.isClosed());
		other.socket.close();
	}

	@Test
	void doesNothingWhenConnectionHasNoSocket() {
		assertFalse(ConnectionSocketCloser.close(new FakeDriverConnection(null).conn));
		assertFalse(ConnectionSocketCloser.close(null));
	}
}
