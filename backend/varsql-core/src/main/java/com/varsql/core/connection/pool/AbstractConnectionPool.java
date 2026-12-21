package com.varsql.core.connection.pool;

import java.sql.Connection;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.daracl.common.utils.StringUtils;

/**
 * 
 * @FileName  : ConnectionPoolAbstract.java
 * @프로그램 설명 : 커넥션 풀 공통(커넥션 옵션 파싱, 풀 설정용 옵션)
 * @Date      : 2018. 2. 8. 
 * @작성자      : ytkim
 * @변경이력 :
 */
public abstract class AbstractConnectionPool implements ConnectionPoolInterface{

	private static final Logger poolLogger = LoggerFactory.getLogger(AbstractConnectionPool.class);

	/** 격리 수준 이름 앞에 붙여도 되는 접두어(java.sql.Connection 상수 이름) */
	private static final String TRANSACTION_PREFIX = "TRANSACTION_";

	public Map getConnectionOptions(String connectionOptions) {
		
		if(StringUtils.isBlank(connectionOptions)) return null;

		Map options = new HashMap();
		String [] tmpOpt = StringUtils.split(connectionOptions, ";");

		String [] optVal = null;
		String tmpKey = "";
		for (int i = 0; i < tmpOpt.length; i++) {

			tmpKey=tmpOpt[i];

			if("".equals(tmpKey.trim())){
				continue;
			}

			optVal = StringUtils.split(tmpKey, "=");

			options.put(optVal[0], ( optVal.length > 1 ? optVal[1]:"" ) );
		}
		
		return options; 
	}

	/**
	 * 풀 설정용 커넥션 옵션 키인지. 이 키는 JDBC 드라이버 속성으로 넘기지 않는다.
	 */
	protected boolean isPoolOption(Object key) {
		String name = String.valueOf(key).trim();
		return ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES.equalsIgnoreCase(name)
				|| ConnectionContants.OPTION_TRANSACTION_ISOLATION.equalsIgnoreCase(name);
	}

	/**
	 * 유휴 커넥션을 닫기까지의 시간(분). 커넥션 옵션에 값(1 이상)이 있으면 그 값, 없거나 잘못된 값이면 기본값.
	 */
	protected long getIdleEvictMinutes(Map options) {
		String value = findOptionValue(options, ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES);

		if (StringUtils.isBlank(value)) {
			return ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES;
		}

		try {
			long minutes = Long.parseLong(value);
			if (minutes > 0) {
				return minutes;
			}
		} catch (NumberFormatException e) {
			// 아래에서 기본값으로 처리
		}

		poolLogger.warn("invalid connection option {}={}, use default {}", ConnectionContants.OPTION_IDLE_CONNECTION_EVICT_MINUTES, value
				, ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES);
		return ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES;
	}

	/**
	 * 커넥션 옵션에 지정한 트랜잭션 격리 수준(java.sql.Connection 상수 값).
	 *
	 * @return 지정한 값. 없거나 잘못된 값이면 null(풀이 기본값을 정한다)
	 */
	protected Integer findTransactionIsolation(Map options) {
		String value = findOptionValue(options, ConnectionContants.OPTION_TRANSACTION_ISOLATION);

		if (StringUtils.isBlank(value)) {
			return null;
		}

		Integer isolation = toTransactionIsolation(value);
		if (isolation == null) {
			poolLogger.warn("invalid connection option {}={}, use pool default", ConnectionContants.OPTION_TRANSACTION_ISOLATION, value);
		}
		return isolation;
	}

	/**
	 * 트랜잭션 격리 수준. 커넥션 옵션에 값이 있으면 그 값, 없거나 잘못된 값이면 기본값(READ_COMMITTED).
	 */
	protected int getTransactionIsolation(Map options) {
		Integer isolation = findTransactionIsolation(options);
		return isolation != null ? isolation : ConnectionContants.DEFAULT_TRANSACTION_ISOLATION;
	}

	/**
	 * java.sql.Connection 격리 수준 상수 값을 이름(TRANSACTION_READ_COMMITTED 등)으로 바꾼다. Hikari 는 이름으로 받는다.
	 */
	protected static String toTransactionIsolationName(int isolation) {
		switch (isolation) {
		case Connection.TRANSACTION_NONE: return TRANSACTION_PREFIX + "NONE";
		case Connection.TRANSACTION_READ_UNCOMMITTED: return TRANSACTION_PREFIX + "READ_UNCOMMITTED";
		case Connection.TRANSACTION_READ_COMMITTED: return TRANSACTION_PREFIX + "READ_COMMITTED";
		case Connection.TRANSACTION_REPEATABLE_READ: return TRANSACTION_PREFIX + "REPEATABLE_READ";
		case Connection.TRANSACTION_SERIALIZABLE: return TRANSACTION_PREFIX + "SERIALIZABLE";
		default: throw new IllegalArgumentException("unknown transaction isolation : " + isolation);
		}
	}

	/** 이름(접두어 TRANSACTION_ 은 있어도 없어도 됨) 또는 상수 값 → java.sql.Connection 격리 수준. 알 수 없으면 null */
	private static Integer toTransactionIsolation(String value) {
		String name = value.trim().toUpperCase(Locale.ROOT);

		if (name.startsWith(TRANSACTION_PREFIX)) {
			name = name.substring(TRANSACTION_PREFIX.length());
		}

		switch (name) {
		case "NONE": case "0": return Connection.TRANSACTION_NONE;
		case "READ_UNCOMMITTED": case "1": return Connection.TRANSACTION_READ_UNCOMMITTED;
		case "READ_COMMITTED": case "2": return Connection.TRANSACTION_READ_COMMITTED;
		case "REPEATABLE_READ": case "4": return Connection.TRANSACTION_REPEATABLE_READ;
		case "SERIALIZABLE": case "8": return Connection.TRANSACTION_SERIALIZABLE;
		default: return null;
		}
	}

	/** 옵션 값(키 대소문자 무시). 없으면 null */
	private static String findOptionValue(Map options, String optionKey) {
		if (options == null) {
			return null;
		}

		for (Object key : options.keySet()) {
			if (optionKey.equalsIgnoreCase(String.valueOf(key).trim())) {
				Object value = options.get(key);
				return value == null ? null : String.valueOf(value).trim();
			}
		}
		return null;
	}
}
