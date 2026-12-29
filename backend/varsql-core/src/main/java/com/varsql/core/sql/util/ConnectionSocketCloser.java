package com.varsql.core.sql.util;

import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.lang.reflect.Proxy;
import java.net.Socket;
import java.sql.Connection;
import java.util.ArrayDeque;
import java.util.IdentityHashMap;

import org.apache.commons.dbcp2.DelegatingConnection;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * 커넥션의 물리 소켓을 닫는다(실행 취소의 마지막 단계).
 *
 * statement.cancel() 과 Connection.abort() 가 모두 듣지 않는 드라이버(Derby, HSQLDB, CUBRID 의 sleep 등)는
 * 실행 스레드가 DB 응답을 기다리며 소켓 읽기에 멈춰 있다. 드라이버의 close / abort 는 실행 중인 연결의 잠금에 막히지만
 * Socket.close() 는 드라이버 잠금과 무관해서 다른 스레드에서 닫을 수 있고, 읽기 대기 중인 스레드가 오류를 받고 빠져나온다.
 *
 * JDBC 표준에는 소켓을 꺼내는 방법이 없어 드라이버 연결 객체의 필드를 따라가며 java.net.Socket 을 찾는다.
 * 소켓이 없는 드라이버(내장 H2, SQLite, HTTP 를 쓰는 ClickHouse)는 찾지 못하고 아무 일도 하지 않는다.
 * DB 서버 쪽 실행까지 멈추는 것은 아니다(Derby, HSQLDB 는 서버에서 SQL 이 끝까지 돈다).
 */
public final class ConnectionSocketCloser {

	private static final Logger logger = LoggerFactory.getLogger(ConnectionSocketCloser.class);

	/** 필드를 따라 내려가는 깊이(확인한 드라이버는 2 ~ 4 단계에 소켓이 있다) */
	private static final int MAX_DEPTH = 7;

	/** 살펴보는 객체 수 제한 */
	private static final int MAX_OBJECTS = 20000;

	private ConnectionSocketCloser() {}

	/**
	 * 커넥션의 물리 소켓을 닫는다.
	 *
	 * @param conn 풀에서 받은 커넥션(또는 드라이버 커넥션)
	 * @return 소켓을 찾아 닫았으면 true
	 */
	public static boolean close(Connection conn) {
		if (conn == null) return false;

		Socket socket;
		try {
			socket = findSocket(unwrap(conn));
		} catch (Throwable e) {
			logger.warn("connection socket find error : {}", e.toString());
			return false;
		}

		if (socket == null) return false;

		try {
			socket.close();
			return true;
		} catch (Throwable e) {
			logger.warn("connection socket close error : {}", e.toString());
			return false;
		}
	}

	/**
	 * 풀이 감싼 커넥션에서 드라이버 커넥션을 꺼낸다.
	 * 풀 객체에서 찾기 시작하면 풀을 거쳐 다른 커넥션의 소켓에 닿을 수 있어, 반드시 드라이버 커넥션에서 시작한다.
	 */
	static Object unwrap(Connection conn) {
		if (conn instanceof DelegatingConnection<?> delegating) {
			Connection driverConnection = delegating.getInnermostDelegateInternal();
			return driverConnection != null ? driverConnection : conn;
		}
		return conn;
	}

	/** 객체의 필드를 너비 우선으로 따라가며 처음 만나는 소켓을 찾는다 */
	static Socket findSocket(Object root) {
		IdentityHashMap<Object, Boolean> seen = new IdentityHashMap<Object, Boolean>();
		ArrayDeque<Object[]> queue = new ArrayDeque<Object[]>();
		queue.add(new Object[] { root, 0 });

		while (!queue.isEmpty() && seen.size() < MAX_OBJECTS) {
			Object[] item = queue.poll();
			Object target = item[0];
			int depth = (Integer) item[1];

			if (target == null || seen.put(target, Boolean.TRUE) != null) continue;
			if (target instanceof Socket socket) return socket;
			if (depth >= MAX_DEPTH) continue;

			// 프록시로 만든 커넥션은 실제 객체를 핸들러가 들고 있다
			if (Proxy.isProxyClass(target.getClass())) {
				queue.add(new Object[] { Proxy.getInvocationHandler(target), depth + 1 });
				continue;
			}

			if (isSkipped(target.getClass())) continue;

			for (Class<?> type = target.getClass(); type != null && type != Object.class; type = type.getSuperclass()) {
				Field[] fields;
				try {
					fields = type.getDeclaredFields();
				} catch (Throwable e) {
					// 선택 라이브러리가 없는 클래스(Oracle 드라이버 등)는 필드를 읽지 못한다
					continue;
				}

				for (Field field : fields) {
					if (Modifier.isStatic(field.getModifiers()) || field.getType().isPrimitive()) continue;
					try {
						field.setAccessible(true);
						queue.add(new Object[] { field.get(target), depth + 1 });
					} catch (Throwable e) {
						// 읽을 수 없는 필드는 건너뛴다
					}
				}
			}
		}
		return null;
	}

	/** JDK 객체와 커넥션 풀 객체 안으로는 들어가지 않는다(풀을 거쳐 다른 커넥션에 닿지 않게 한다) */
	private static boolean isSkipped(Class<?> type) {
		String name = type.getName();
		return type.isArray() || name.startsWith("java.") || name.startsWith("javax.") || name.startsWith("jdk.") || name.startsWith("sun.")
				|| name.startsWith("org.apache.commons.pool2.") || name.startsWith("org.apache.commons.dbcp2.");
	}
}
