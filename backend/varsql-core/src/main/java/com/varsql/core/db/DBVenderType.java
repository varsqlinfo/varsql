package com.varsql.core.db;

/**
 *
 * @FileName  : DBVenderType.java
 * @프로그램 설명 : db type
 * @Date      : 2019. 11. 26.
 * @작성자      : ytkim
 * @변경이력 :
 */
public enum DBVenderType {
	MYSQL("mysql", "com.mysql.jdbc.Driver", false, 3306),
    DB2("db2", "com.ibm.db2.jcc.DB2Driver", false, 50000),
    ORACLE("oracle", "oracle.jdbc.driver.OracleDriver", false, 1521, "xe"),
    // SQL Server 는 스키마(dbo 등)를 골라 객체를 찾는다(스키마는 2005 부터 있다). 스키마 선택 목록은 접속한 DB 의 스키마 목록이다.
    // 예전에는 DB 이름을 스키마 자리에 넘겨(useDatabaseName=true) 매퍼의 "TABLE_SCHEMA = #{schema}" 조건에 DB 이름이 들어가
    // 테이블 · 뷰 목록이 항상 비어 나왔다(2026-12-24 SQL Server 2022 에서 확인). 버전 차이(시퀀스)는 SqlserverDBMeta 의 버전 목록으로 나눈다
    SQLSERVER("sqlserver", "com.microsoft.sqlserver.jdbc.SQLServerDriver", false, 1433),
    MARIADB("mariadb", "org.mariadb.jdbc.Driver", false, 3306),
    DERBY("derby", "org.apache.derby.client.ClientAutoloadedDriver", false, 1527),
    HSQLDB("hsqldb", "org.hsqldb.jdbc.JDBCDriver", false, 9001),
    POSTGRESQL("postgresql", "org.postgresql.Driver", false, 5432),
    H2("h2", "org.h2.Driver", false, 9092),
    TIBERO("tibero", "com.tmax.tibero.jdbc.TbDriver", false, 8629),
    CUBRID("cubrid", "cubrid.jdbc.driver.CUBRIDDriver", false, 33000),
    SYBASE("sybase", "com.sybase.jdbc4.jdbc.SybDriver",false, 5000),
    SQLITE("sqlite", "org.sqlite.JDBC", false, -1),
    FIREBIRD("firebird", "org.firebirdsql.jdbc.FBDriver", false, 3050),
    CLICKHOUSE("clickhouse", "com.clickhouse.jdbc.ClickHouseDriver", false, 8123),
    ALTIBASE("altibase", "Altibase.jdbc.driver.AltibaseDriver", false, 20300),
	OTHER("other", null, false, -1);
	
	private String dbVenderName;
	
	private String driverClass;
	
	private boolean useDatabaseName;

	private String defaultDatabaseName;
	
	private int defaultPort;
	
	private DBVenderType(String db, String driverClass, boolean useDatabaseName, int defaultPort){
		this(db, driverClass, useDatabaseName, defaultPort,  "");
	}
	
	private DBVenderType(String db, String driverClass, boolean useDatabaseName, int defaultPort, String defaultDatabaseName){
		this.dbVenderName =db;
		this.driverClass =driverClass;
		this.useDatabaseName =useDatabaseName;
		this.defaultPort =defaultPort;
		this.defaultDatabaseName =defaultDatabaseName;
	}
	
	public String getDbVenderName() {
		return dbVenderName;
	}
	
	public String getName() {
		return name();
	}
	
	public int getDefaultPort() {
		return defaultPort;
	}

	public boolean isUseDatabaseName() {
		return useDatabaseName;
	}

	public String getDriverClass() {
		return driverClass;
	}

	public String getDefaultDatabaseName() {
		return defaultDatabaseName;
	}
	
	public static DBVenderType getDBType(String db) {
		if(db != null) {
			for (DBVenderType dbType : values()) {
				if(db.equalsIgnoreCase(dbType.name())) {
					return dbType;
				}
			}
		}
		return DBVenderType.OTHER;
	}

}
