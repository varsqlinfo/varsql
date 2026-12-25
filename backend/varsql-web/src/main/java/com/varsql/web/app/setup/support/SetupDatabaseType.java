package com.varsql.web.app.setup.support;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 설치할 때 고를 수 있는 내부 DB(메타 DB) 종류.
 * 종류마다 config/db/changeset/{type}/ 에 스키마 스크립트가 있다.
 */
public enum SetupDatabaseType {
	H2("h2", "H2 (내장)", "jdbc:h2:", null, '"'
		, new String[] {"org.h2.Driver"}
		, "org.quartz.impl.jdbcjobstore.StdJDBCDelegate", null)
	, MYSQL("mysql", "MySQL", "jdbc:mysql:", "jdbc:mysql://localhost:3306/varsql", '`'
		, new String[] {"com.mysql.cj.jdbc.Driver", "com.mysql.jdbc.Driver"}
		, "org.quartz.impl.jdbcjobstore.StdJDBCDelegate", null)
	, MARIADB("mariadb", "MariaDB", "jdbc:mariadb:", "jdbc:mariadb://localhost:3306/varsql", '`'
		, new String[] {"org.mariadb.jdbc.Driver"}
		, "org.quartz.impl.jdbcjobstore.StdJDBCDelegate", null)
	, ORACLE("oracle", "Oracle", "jdbc:oracle:", "jdbc:oracle:thin:@localhost:1521/ORCLPDB1", '"'
		, new String[] {"oracle.jdbc.OracleDriver", "oracle.jdbc.driver.OracleDriver"}
		// OracleDelegate 는 oracle.sql.BLOB 을 직접 써서, 설치 화면에서 올린 드라이버(별도 클래스 로더)로는 NoClassDefFoundError 로 서버가 뜨지 않는다
		// (2026-12-24 Oracle Free 23 에서 발생). 표준 JDBC 만 쓰는 StdJDBCDelegate 를 쓴다(Tibero 와 같다)
		, "org.quartz.impl.jdbcjobstore.StdJDBCDelegate", null)
	, SQLSERVER("sqlserver", "SQL Server", "jdbc:sqlserver:", "jdbc:sqlserver://localhost:1433;databaseName=varsql;encrypt=false", '"'
		, new String[] {"com.microsoft.sqlserver.jdbc.SQLServerDriver"}
		, "org.quartz.impl.jdbcjobstore.MSSQLDelegate"
		, "SELECT * FROM {0}LOCKS WITH (UPDLOCK,ROWLOCK) WHERE SCHED_NAME = {1} AND LOCK_NAME = ?")
	, POSTGRESQL("postgresql", "PostgreSQL", "jdbc:postgresql:", "jdbc:postgresql://localhost:5432/varsql", '"'
		, new String[] {"org.postgresql.Driver"}
		, "org.quartz.impl.jdbcjobstore.PostgreSQLDelegate", null)
	, CUBRID("cubrid", "CUBRID", "jdbc:cubrid:", "jdbc:cubrid:localhost:33000:varsql:::?charset=UTF-8", '"'
		, new String[] {"cubrid.jdbc.driver.CUBRIDDriver"}
		// Quartz 의 CUBRIDDelegate 는 c3p0 · CUBRID 드라이버 클래스를 직접 써서 서버가 뜨지 않는다. 표준 JDBC 만 쓰는 delegate 를 쓴다
		, "com.varsql.web.scheduler.quartz.CubridJdbcDelegate", null)
	, TIBERO("tibero", "Tibero", "jdbc:tibero:", "jdbc:tibero:thin:@localhost:8629:tibero", '"'
		, new String[] {"com.tmax.tibero.jdbc.TbDriver"}
		, "org.quartz.impl.jdbcjobstore.StdJDBCDelegate", null);

	private final String type;
	private final String label;
	private final String urlPrefix;
	private final String urlExample;
	private final char quote;
	private final String[] driverClasses;
	private final String quartzDelegate;
	private final String quartzLockSql;

	SetupDatabaseType(String type, String label, String urlPrefix, String urlExample, char quote, String[] driverClasses, String quartzDelegate, String quartzLockSql) {
		this.type = type;
		this.label = label;
		this.urlPrefix = urlPrefix;
		this.urlExample = urlExample;
		this.quote = quote;
		this.driverClasses = driverClasses;
		this.quartzDelegate = quartzDelegate;
		this.quartzLockSql = quartzLockSql;
	}

	public String getType() {
		return type;
	}

	public String getUrlPrefix() {
		return urlPrefix;
	}

	public String getQuartzDelegate() {
		return quartzDelegate;
	}

	public String getQuartzLockSql() {
		return quartzLockSql;
	}

	public boolean isEmbedded() {
		return this == H2;
	}

	/**
	 * 이름을 그 DB 의 방식으로 감싼다. 예약어 컬럼(UID 등)을 직접 쓰는 SQL 에 쓴다.
	 * 엔티티가 같은 이름을 대문자로 감싸 쓰므로 대문자로 맞춘다.
	 */
	public String quote(String name) {
		return quote + name.toUpperCase() + quote;
	}

	/**
	 * 쓸 수 있는 JDBC 드라이버 클래스(클래스 경로 또는 설치 화면에서 올린 jar). 없으면 null
	 */
	public String availableDriverClass() {
		return driverClassIn(com.varsql.core.common.util.MetaDbDriverLoader.classLoader());
	}

	/** loader 에서 찾을 수 있는 JDBC 드라이버 클래스. 없으면 null */
	public String driverClassIn(ClassLoader loader) {
		for (String driverClass : driverClasses) {
			if (com.varsql.core.common.util.MetaDbDriverLoader.isDriverClass(driverClass, loader)) {
				return driverClass;
			}
		}
		return null;
	}

	/** 드라이버가 없을 때 안내에 쓰는 대표 클래스 이름 */
	public String primaryDriverClass() {
		return driverClasses[0];
	}

	public static SetupDatabaseType of(String type) {
		if (type != null) {
			for (SetupDatabaseType item : values()) {
				if (item.type.equalsIgnoreCase(type.trim())) {
					return item;
				}
			}
		}
		return null;
	}

	/**
	 * 설치 화면에 내려주는 목록(type, label, urlExample, driverClass, driverAvailable)
	 */
	public static List<Map<String, Object>> toList() {
		List<Map<String, Object>> list = new ArrayList<>();
		for (SetupDatabaseType item : values()) {
			Map<String, Object> info = new LinkedHashMap<>();
			info.put("type", item.type);
			info.put("label", item.label);
			info.put("embedded", item.isEmbedded());
			info.put("urlExample", item.urlExample);
			info.put("driverClass", item.primaryDriverClass());
			info.put("driverAvailable", item.availableDriverClass() != null);
			list.add(info);
		}
		return list;
	}
}
