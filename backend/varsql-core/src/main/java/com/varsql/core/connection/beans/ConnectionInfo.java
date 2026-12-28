package com.varsql.core.connection.beans;

import java.io.Serializable;
import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.persistence.Transient;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.varsql.core.common.constants.BlankConstants;
import com.varsql.core.db.meta.DBVersionInfo;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
public class ConnectionInfo implements Serializable {

	private static final long serialVersionUID = -3088926375387532055L;

	private String connid;
	private DBVersionInfo version;
	private String aliasName;
	private String type;
	private String url;
	private String username;
	
	private String schema;
	
	private String databaseName;

	@Transient
	@JsonIgnore
	private String password;
	private int connectionTimeOut;
	private int exportCount;
	private int maxSelectCount;
	private int initialSize=5;
	private int maxActive=10;
	private int minIdle=3;
	private int maxIdle=5;
	
	private long maxWait=60000;
	
	private long timebetweenevictionrunsmillis;
	private boolean testWhileIdle;
	private String validationQuery;
	private String connectionOptions;
	
	private boolean enableConnectionPool;
	
	/** 풀을 만들었는지. ConnectionFactory 가 잠금 없이 읽으므로 volatile(풀 등록 뒤 true, 종료 전 false) */
	private volatile boolean createConnectionPool;
	
	private boolean useColumnLabel;

	/** 읽기 전용. true 면 SELECT 만 실행할 수 있다(VTCONNECTION.ONLY_SELECT_YN) */
	private boolean onlySelect;

	private JDBCDriverInfo jdbcDriverInfo;
	
	@Builder
	public ConnectionInfo(String connid, DBVersionInfo version, String aliasName, String type, String url, String username, String password
			, int connectionTimeOut, int exportCount, int initialSize, int maxActive, int minIdle, int maxIdle, long maxWait
			, long timebetweenevictionrunsmillis, boolean testWhileIdle, String validationQuery, String useColumnLabel
			, String connectionOptions, boolean enableConnectionPool, JDBCDriverInfo jdbcDriverInfo, String schema, String databaseName, boolean createConnectionPool
			, int maxSelectCount, boolean onlySelect) {
		
		this.connid = connid;
		this.aliasName = aliasName;
		this.type = type;
		this.url = url;
		this.username = username;
		this.password = password;
		this.connectionTimeOut = connectionTimeOut;
		this.exportCount = exportCount;
		this.initialSize = initialSize;
		this.maxActive = maxActive;
		this.minIdle = minIdle;
		this.maxIdle = maxIdle;
		this.maxWait = maxWait;
		this.version = version;
		this.timebetweenevictionrunsmillis = timebetweenevictionrunsmillis;
		this.testWhileIdle = testWhileIdle;
		this.validationQuery = validationQuery;
		this.useColumnLabel = "Y".equals(useColumnLabel);
		this.connectionOptions = connectionOptions;
		this.enableConnectionPool = enableConnectionPool;
		this.jdbcDriverInfo = jdbcDriverInfo;
		this.schema = schema;
		this.databaseName = databaseName;
		this.createConnectionPool = createConnectionPool;
		this.maxSelectCount = maxSelectCount;
		this.onlySelect = onlySelect;
	}
	
	public void setEnableConnectionPool(boolean enableConnectionPool){
		this.enableConnectionPool = enableConnectionPool;
	}
	
	public void setSchema(String schema) {
		this.schema = schema;
	}
	
	public void setDatabaseName(String databaseName) {
		this.databaseName = databaseName;
	}
	
	public void setCreateConnectionPool(boolean createConnectionPool) {
		this.createConnectionPool = createConnectionPool;
	}
	
	@Override
	public String toString() {

		StringBuilder result = new StringBuilder();

	    result.append(this.getClass().getName() ).append( " { " ).append( BlankConstants.NEW_LINE);
	    result.append(" connid: ").append(connid).append(BlankConstants.NEW_LINE);
	    result.append(" version: ").append(version).append(BlankConstants.NEW_LINE);
	    result.append(" aliasName: ").append(aliasName).append(BlankConstants.NEW_LINE);
	    result.append(" schema: ").append(schema).append(BlankConstants.NEW_LINE);
	    result.append(" databaseName: ").append(databaseName).append(BlankConstants.NEW_LINE);
	    result.append(" type: " ).append( type ).append( BlankConstants.NEW_LINE);
	    result.append(" url: " ).append( url ).append( BlankConstants.NEW_LINE);
	    result.append(" username: " ).append( username ).append( BlankConstants.NEW_LINE);
	    // 커넥션 풀 생성 로그 등에 그대로 찍히므로 비밀번호는 남기지 않는다
	    result.append(" password: " ).append( password == null || password.isEmpty() ? "" : "******" ).append( BlankConstants.NEW_LINE);
	    result.append(" initialSize: " ).append( initialSize ).append( BlankConstants.NEW_LINE);
	    result.append(" maxActive: " ).append( maxActive ).append( BlankConstants.NEW_LINE);
	    result.append(" minIdle: " ).append( minIdle ).append( BlankConstants.NEW_LINE);
	    result.append(" maxIdle: " ).append( maxIdle ).append( BlankConstants.NEW_LINE);
	    result.append(" maxWait: " ).append( maxWait ).append( BlankConstants.NEW_LINE);
	    result.append(" connection_opt: " ).append( connectionOptions ).append( BlankConstants.NEW_LINE);
	    result.append(" timebetweenevictionrunsmillis: " ).append( timebetweenevictionrunsmillis ).append( BlankConstants.NEW_LINE);
	    result.append(" useColumnLabel: " ).append( useColumnLabel ).append( BlankConstants.NEW_LINE);
	    result.append(" test_while_idle: " ).append( testWhileIdle ).append( BlankConstants.NEW_LINE);
	    result.append(" validation_query: " ).append( validationQuery ).append( BlankConstants.NEW_LINE);
	    result.append(" enableConnectionPool: " ).append( enableConnectionPool ).append( BlankConstants.NEW_LINE);
	    result.append(" createConnectionPool: " ).append( createConnectionPool ).append( BlankConstants.NEW_LINE);
	    result.append("}");

	    return result.toString();
	}

	/**
	 * DB 종류(버전)가 정한 기본 드라이버 속성. 없으면 빈 Map.
	 * 값은 각 DB 의 DBMeta 가 DBVersionInfo.defaultConnectionOptions 로 정한다(예 : ClickHouse 의 jdbc_ignore_unsupported_values)
	 */
	public Map<String, String> defaultConnectionOptions() {
		if (version == null || version.getDefaultConnectionOptions() == null) {
			return Map.of();
		}
		return version.getDefaultConnectionOptions();
	}

	/** 메타 조회용 커넥션의 드라이버 속성 = 기본 속성 + 메타 조회 전용 속성(DBVersionInfo.metaConnectionOptions) */
	public Map<String, String> metaConnectionOptions() {
		Map<String, String> options = new LinkedHashMap<>(defaultConnectionOptions());
		if (version != null && version.getMetaConnectionOptions() != null) {
			options.putAll(version.getMetaConnectionOptions());
		}
		return options;
	}

}
