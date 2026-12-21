package com.varsql.core.connection.pool;

import java.sql.Connection;

/**
 * 
 * @FileName : ConnectionContants.java
 * @작성자 	 : ytkim
 * @Date	 : 2014. 2. 21.
 * @프로그램설명: 커넥션 풀 기본값과 풀 설정용 커넥션 옵션 키
 * @변경이력	:
 */
public interface ConnectionContants {

	/** 놀고 있는(유휴) 커넥션을 닫기까지의 기본 시간(분). DBCP2 기본값(30분)을 그대로 쓴다 */
	int IDLE_CONNECTION_EVICT_MINUTES = 30;

	/**
	 * 풀에서 커넥션을 기다리는 최대 시간(ms). ConnectionInfo.maxWait 가 없으면(0 이하) 이 값을 쓴다.
	 * DBCP2 기본값은 무한 대기라, 풀 종료 / 초기화와 겹친 요청이 닫힌 풀에서 영원히 기다릴 수 있었다.
	 */
	long DEFAULT_MAX_WAIT_MILLIS = 60000L;

	/** 커넥션 기본 트랜잭션 격리 수준(DBCP2). Hikari 는 옵션이 없으면 드라이버 기본값을 쓴다 */
	int DEFAULT_TRANSACTION_ISOLATION = Connection.TRANSACTION_READ_COMMITTED;

	/*
	 * 커넥션 옵션(key=value;key=value)에 넣으면 풀 설정 기본값 대신 쓰는 키.
	 * 풀 설정이므로 JDBC 드라이버 속성으로는 넘기지 않는다. 키는 대소문자를 가리지 않는다.
	 */

	/** 유휴 커넥션을 닫기까지의 시간(분, 1 이상). 예) IDLE_CONNECTION_EVICT_MINUTES=5 */
	String OPTION_IDLE_CONNECTION_EVICT_MINUTES = "IDLE_CONNECTION_EVICT_MINUTES";

	/**
	 * 트랜잭션 격리 수준. 이름(NONE, READ_UNCOMMITTED, READ_COMMITTED, REPEATABLE_READ, SERIALIZABLE, 앞에 TRANSACTION_ 을 붙여도 됨)
	 * 또는 java.sql.Connection 상수 값(0, 1, 2, 4, 8). 예) TRANSACTION_ISOLATION=READ_UNCOMMITTED
	 */
	String OPTION_TRANSACTION_ISOLATION = "TRANSACTION_ISOLATION";
}
