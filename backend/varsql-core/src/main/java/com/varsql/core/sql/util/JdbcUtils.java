package com.varsql.core.sql.util;

import java.io.IOException;
import java.sql.Connection;
import java.sql.Driver;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.sql.Statement;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import org.slf4j.LoggerFactory;

import com.varsql.core.common.util.JdbcDriverLoader;
import com.varsql.core.configuration.prop.ValidationProperty;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.datasource.SingleConnectionDataSource;
import com.varsql.core.db.datasource.SingleDriverDataSource;
import com.varsql.core.exception.ConnectionException;
import com.daracl.common.app.beans.FileInfo;

public final class JdbcUtils {
	
	private final static int FETCH_COUNT = 1000;
	
	private JdbcUtils() {}

	public static void close(ResultSet rs) {
		close(null, null, rs);
	}

	public static void close(Statement stmt) {
		close(null, stmt, null);
	}

	public static void close(Statement stmt, ResultSet rs) {
		close(null, stmt, rs);
	}

	public static void close(Connection con) {
		close(con, null, null);
	}

	public static void close(Connection con, Statement stmt) {
		close(con, stmt, null);
	}

	public static void close(Connection con, Statement stmt, ResultSet rs) {
		try {if (rs != null)  rs.close();} catch (SQLException e) {}
		try {if (stmt != null) stmt.close();} catch (Exception ex) {}
		try {if (con != null) con.close();} catch (SQLException e) {}
	}
	
	public static void setStatementFetchSize(Statement statement, int maxRow) throws SQLException {
		setStatementFetchSize(statement, maxRow, FETCH_COUNT);
	}
	
	public static void setStatementFetchSize(Statement statement, int maxRow, int fetchCount) throws SQLException {
		statement.setFetchSize(maxRow <= 0 ? fetchCount : (maxRow > fetchCount ? fetchCount : maxRow));
	}
	
	public static void connectionCheck(String driverId, String driverClass, String dbType, String connectionUrl, Properties p,
			List<FileInfo> driverJarFiles, String validationQuery, int networkTimeout, int queryTimeout) throws ClassNotFoundException, IOException, SQLException, InstantiationException, IllegalAccessException {

		// 접속 시 파일 접근 / 코드 실행이 가능한 드라이버 옵션은 막는다
		JdbcUrlValidator.validate(connectionUrl, p);

		boolean ok = JdbcNetworkChecker.check(connectionUrl, DBVenderType.getDBType(dbType),  (int) TimeUnit.SECONDS.toMillis(networkTimeout));
		
		if (!ok) {
		    throw new IllegalStateException("DB network unreachable");
		}
		
		PreparedStatement pstmt = null;

		Connection connChk = null;
		try {
			Driver dbDriver = JdbcDriverLoader.checkDriver(JDBCDriverInfo.builder().driverId(driverId)
					.driverClass(driverClass).driverFiles(driverJarFiles).build());
			
			connChk = dbDriver.connect(connectionUrl, p);
			
			setNetworkTimeout(connChk, dbType, networkTimeout);
			
			pstmt = connChk.prepareStatement(validationQuery);

			pstmt.setQueryTimeout(queryTimeout);

			pstmt.executeQuery();
			connChk.close();
			
		}finally {
			JdbcUtils.close(connChk, pstmt, null);
		}
	}
	
	/**
	 * set network timeout
	 *  
	 * @param connChk connection 
	 * @param dbType	db type
	 * @param networkTimeout	timeout value
	 * @throws SQLException
	 */
	public static void setNetworkTimeout(Connection connChk, String dbType, int networkTimeout) throws SQLException {
		if(connChk == null || networkTimeout <= 0) {
			return;
		}

		// MySQL 드라이버는 executor 로 작업을 바로 실행하고, 그 밖의 드라이버는 같이 쓰는 데몬 스레드에서 실행한다.
		// 예전에는 hasMethodName 이 Class 객체의 메서드를 찾아 항상 false 여서 타임아웃이 걸리지 않았다.
		// 호출마다 newSingleThreadExecutor 를 만들면 닫지 않는 스레드가 쌓이므로 하나를 같이 쓴다.
		Executor executor = "mysql".equalsIgnoreCase(dbType) ? new MysqlExecutor() : NETWORK_TIMEOUT_EXECUTOR;
		try {
			connChk.setNetworkTimeout(executor, (int) TimeUnit.SECONDS.toMillis(networkTimeout));
		} catch (SQLFeatureNotSupportedException | AbstractMethodError | UnsupportedOperationException e) {
			// 오래된 드라이버(JDBC 4.1 이전)는 지원하지 않는다. 타임아웃 없이 진행한다
			LoggerFactory.getLogger(JdbcUtils.class).debug("setNetworkTimeout not supported : {}", connChk.getClass().getName());
		} catch (SQLException e) {
			// CUBRID 드라이버는 지원하지 않는 기능을 SQLException(원인 UnsupportedOperationException)으로 던진다(2026-12-25 CUBRID JDBC 10.1 에서 설치 · 접속 실패)
			if (!(e.getCause() instanceof UnsupportedOperationException)) {
				throw e;
			}
			LoggerFactory.getLogger(JdbcUtils.class).debug("setNetworkTimeout not supported : {}", connChk.getClass().getName());
		}
	}

	/** setNetworkTimeout 용 executor(데몬 스레드라 종료를 막지 않는다) */
	private static final Executor NETWORK_TIMEOUT_EXECUTOR = Executors.newCachedThreadPool(runnable -> {
		Thread thread = new Thread(runnable, "varsql-jdbc-network-timeout");
		thread.setDaemon(true);
		return thread;
	});

	public static boolean connectionTest(DBVenderType dbType, String driverClass, String connectionUrl,  String user,
			 String pw, int networkTimeout, int queryTimeout) throws ClassNotFoundException, IOException, SQLException, InstantiationException, IllegalAccessException {

		// 접속 시 파일 접근 / 코드 실행이 가능한 드라이버 옵션은 막는다
		JdbcUrlValidator.validateUrl(connectionUrl);

		boolean ok = JdbcNetworkChecker.check(connectionUrl, dbType,  (int) TimeUnit.SECONDS.toMillis(networkTimeout));
		
		if (!ok) {
		    throw new IllegalStateException("DB network unreachable");
		}

		PreparedStatement pstmt = null;
		
		Connection connChk = null;
		try {
			
			// 설치 화면에서 올린 jar 의 드라이버도 쓴다
			if(!com.varsql.core.common.util.MetaDbDriverLoader.isAvailable(driverClass)) {
				throw new ClassNotFoundException(driverClass);
			}
			connChk= com.varsql.core.common.util.MetaDbDriverLoader.getConnection(driverClass, connectionUrl, user, pw);
			
			setNetworkTimeout(connChk, dbType.getName(), networkTimeout);
			
			pstmt = connChk.prepareStatement(ValidationProperty.getInstance().validationQuery(dbType));
			
			pstmt.setQueryTimeout(queryTimeout);
			
			pstmt.executeQuery();
			connChk.close();
			
			return true; 
		}finally {
			JdbcUtils.close(connChk, pstmt, null);
		}
	}
	
	public static DataSource getDataSource(ConnectionInfo connInfo) throws InstantiationException, IllegalAccessException, ClassNotFoundException, IOException {
		// 접속 시 파일 접근 / 코드 실행이 가능한 드라이버 옵션은 막는다
		JdbcUrlValidator.validateUrl(connInfo.getUrl());

		Driver dbDriver = null;
		
		if (connInfo.getJdbcDriverInfo() != null) {
			dbDriver = JdbcDriverLoader.getInstance().load(connInfo.getJdbcDriverInfo());
			if (dbDriver == null) {
				throw new ConnectionException("jdbc driver load fail : " + connInfo.getJdbcDriverInfo());
			}
		}
		
    	if(dbDriver != null) {
    		SingleDriverDataSource dataSource = new SingleDriverDataSource(dbDriver, connInfo.getUrl(), connInfo.getUsername(), connInfo.getPassword());
    		dataSource.setConnectionProperties(defaultConnectionProperties(connInfo));
    		return dataSource;
    	}else if(connInfo.getJdbcDriverInfo() != null) {
			SingleConnectionDataSource dataSource = new SingleConnectionDataSource(connInfo.getJdbcDriverInfo().getDriverClass(), connInfo.getUrl(), connInfo.getUsername(), connInfo.getPassword());
			dataSource.setConnectionProperties(defaultConnectionProperties(connInfo));
			return dataSource;
    	}else {
    		throw new ConnectionException("jdbc driver info is required to build a data source : " + connInfo.getConnid());
    	}
	}
	
	/** DB 종류가 정한 기본 드라이버 속성(DBVersionInfo.defaultConnectionOptions) */
	private static Properties defaultConnectionProperties(ConnectionInfo connInfo) {
		Properties props = new Properties();
		connInfo.defaultConnectionOptions().forEach(props::setProperty);
		return props;
	}

	private static class MysqlExecutor implements Executor {
		@Override
		public void execute(Runnable command) {
			try {
				command.run();
			} catch (Exception ex) {
				LoggerFactory.getLogger(JdbcUtils.class).error("Failed to execute: {}", command, ex);
			}
		}
	}
}
