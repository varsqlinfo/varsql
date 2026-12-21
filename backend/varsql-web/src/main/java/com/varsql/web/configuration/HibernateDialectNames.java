package com.varsql.web.configuration;

import java.util.Map;

/**
 * Hibernate 5 dialect 클래스 이름을 Hibernate 6 이름으로 바꾼다.
 *
 * 기존 설치본의 외부 설정(config/hibernate.properties)에 Hibernate 5 dialect 이름이 남아 있어도
 * 설정 파일을 고치지 않고 기동할 수 있게 하기 위한 것이다. 버전별 dialect 는 Hibernate 6 에서
 * DB 버전을 자동으로 판별하는 단일 dialect 로 합쳐졌다.
 */
public final class HibernateDialectNames {

	private static final String PREFIX = "org.hibernate.dialect.";

	private static final Map<String, String> RENAMED = Map.ofEntries(
		Map.entry("CUBRIDDialect", "org.hibernate.community.dialect.CUBRIDDialect"),
		Map.entry("SybaseASE15Dialect", PREFIX + "SybaseASEDialect"),
		Map.entry("SybaseASE157Dialect", PREFIX + "SybaseASEDialect"),
		Map.entry("SQLServer2005Dialect", PREFIX + "SQLServerDialect"),
		Map.entry("SQLServer2008Dialect", PREFIX + "SQLServerDialect"),
		Map.entry("SQLServer2012Dialect", PREFIX + "SQLServerDialect"),
		Map.entry("SQLServer2016Dialect", PREFIX + "SQLServerDialect"),
		Map.entry("DB2400Dialect", PREFIX + "DB2iDialect"),
		Map.entry("DB2390Dialect", PREFIX + "DB2zDialect"),
		Map.entry("H2Dialect", PREFIX + "H2Dialect")
	);

	private HibernateDialectNames() {}

	public static String toHibernate6(String dialect) {
		if (dialect == null) {
			return null;
		}
		String name = dialect.trim();
		if (!name.startsWith(PREFIX)) {
			return name;
		}
		String simple = name.substring(PREFIX.length());

		if (RENAMED.containsKey(simple)) {
			return RENAMED.get(simple);
		}
		if (simple.matches("Oracle(8i|9i|10g|12c)Dialect")) {
			return PREFIX + "OracleDialect";
		}
		if (simple.matches("PostgreSQL(81|82|9|91|92|93|94|95|10)?Dialect") || simple.matches("PostgreSQL\\d+Dialect")) {
			return PREFIX + "PostgreSQLDialect";
		}
		if (simple.matches("MySQL(5|55|57|8)?(InnoDB|MyISAM)?Dialect")) {
			return PREFIX + "MySQLDialect";
		}
		if (simple.matches("MariaDB\\d*Dialect")) {
			return PREFIX + "MariaDBDialect";
		}
		if (simple.matches("DB2\\d*Dialect")) {
			return PREFIX + "DB2Dialect";
		}
		return name;
	}
}
