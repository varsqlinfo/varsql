package com.varsql.core.common.util;

import java.io.File;
import java.io.IOException;
import java.net.URL;
import java.net.URLClassLoader;
import java.sql.Connection;
import java.sql.Driver;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Properties;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.configuration.AbstractConfiguration;

/**
 * 내부 db(메타 db)의 JDBC 드라이버 읽기.
 * 드라이버는 서버 클래스 경로(war, 실행형 배포판의 app 폴더, Tomcat 의 lib)에서 먼저 찾고,
 * 없으면 설치 화면에서 올린 jar({설치 경로}/jdbcDriver/meta/*.jar)에서 찾는다.
 *
 * Configuration 을 만드는 도중에도 불리므로 Configuration.getInstance() 를 쓰지 않는다.
 */
public final class MetaDbDriverLoader {

	private static final Logger logger = LoggerFactory.getLogger(MetaDbDriverLoader.class);

	/** 설치 경로 아래의 드라이버 폴더 */
	public static final String DRIVER_DIR = "jdbcDriver/meta";

	private static URLClassLoader uploadedLoader;
	private static boolean loaded;

	private MetaDbDriverLoader() {
	}

	/** 올린 드라이버 jar 를 두는 폴더 */
	public static File driverDir() {
		return new File(new AbstractConfiguration() {}.getInstallRoot(), DRIVER_DIR);
	}

	/** 폴더의 jar 목록(이름 순). 폴더가 없으면 빈 목록 */
	public static List<File> jarFiles(File dir) {
		File[] files = dir.listFiles((parent, name) -> name.toLowerCase().endsWith(".jar"));
		if (files == null) {
			return new ArrayList<>();
		}
		Arrays.sort(files);
		return new ArrayList<>(Arrays.asList(files));
	}

	/** jar 들을 읽는 클래스 로더. 클래스 경로에 있는 클래스가 먼저다(parent first) */
	public static URLClassLoader newClassLoader(List<File> jars) throws IOException {
		List<URL> urls = new ArrayList<>();
		for (File jar : jars) {
			urls.add(jar.toURI().toURL());
		}
		return new URLClassLoader(urls.toArray(new URL[0]), baseClassLoader());
	}

	private static ClassLoader baseClassLoader() {
		ClassLoader loader = Thread.currentThread().getContextClassLoader();
		return loader != null ? loader : MetaDbDriverLoader.class.getClassLoader();
	}

	/**
	 * 드라이버를 찾는 클래스 로더. 올린 jar 가 없으면 서버의 클래스 로더 그대로다.
	 */
	public static synchronized ClassLoader classLoader() {
		if (!loaded) {
			loaded = true;
			List<File> jars = jarFiles(driverDir());
			if (!jars.isEmpty()) {
				try {
					uploadedLoader = newClassLoader(jars);
					logger.info("meta db jdbc driver jars : {}", jars);
				} catch (IOException e) {
					logger.error("meta db jdbc driver jar load error : {}", e.getMessage(), e);
				}
			}
		}
		return uploadedLoader != null ? uploadedLoader : baseClassLoader();
	}

	/** 올린 jar 가 있는지(있을 때만 연결 풀에 클래스 로더를 지정한다) */
	public static synchronized boolean hasUploadedJars() {
		classLoader();
		return uploadedLoader != null;
	}

	/** 폴더의 jar 가 바뀌었을 때 다시 읽게 한다(열어 둔 jar 파일도 닫는다) */
	public static synchronized void reset() {
		if (uploadedLoader != null) {
			try {
				uploadedLoader.close();
			} catch (IOException e) {
				logger.warn("meta db jdbc driver class loader close error : {}", e.getMessage());
			}
		}
		uploadedLoader = null;
		loaded = false;
	}

	/** 드라이버 클래스가 있는지(클래스 경로 또는 올린 jar) */
	public static boolean isAvailable(String driverClass) {
		return isDriverClass(driverClass, classLoader());
	}

	/** loader 에서 driverClass 를 찾을 수 있고 java.sql.Driver 인지 */
	public static boolean isDriverClass(String driverClass, ClassLoader loader) {
		try {
			return Driver.class.isAssignableFrom(Class.forName(driverClass, false, loader));
		} catch (ClassNotFoundException | LinkageError e) {
			return false;
		}
	}

	/**
	 * 접속 정보로 내부 db 연결. 접속 정보에 적힌 드라이버를 먼저 쓰고(설치 화면에서 올린 jar 의 드라이버 포함), 없으면 db 종류의 기본 드라이버를 쓴다.
	 */
	public static Connection getConnection(com.varsql.core.connection.beans.ConnectionInfo connectionInfo) throws SQLException {
		String driverClass = connectionInfo.getJdbcDriverInfo() == null ? null : connectionInfo.getJdbcDriverInfo().getDriverClass();
		if (driverClass == null || driverClass.isEmpty() || !isAvailable(driverClass)) {
			driverClass = com.varsql.core.db.DBVenderType.getDBType(connectionInfo.getType()).getDriverClass();
		}
		return getConnection(driverClass, connectionInfo.getUrl(), connectionInfo.getUsername(), connectionInfo.getPassword());
	}

	/**
	 * 내부 db 연결. 드라이버 클래스를 찾으면 그 드라이버로 바로 연결한다
	 * (올린 jar 의 드라이버는 DriverManager 가 돌려주지 않는다).
	 * 클래스를 못 찾으면 이전처럼 DriverManager 에 등록된 드라이버를 쓴다.
	 */
	public static Connection getConnection(String driverClass, String url, String username, String password) throws SQLException {
		if (driverClass != null && !driverClass.isEmpty()) {
			Driver driver = null;
			try {
				Class<?> type = Class.forName(driverClass, true, classLoader());
				if (Driver.class.isAssignableFrom(type)) {
					driver = (Driver) type.getDeclaredConstructor().newInstance();
				}
			} catch (ClassNotFoundException | LinkageError e) {
				// 드라이버 버전에 따라 클래스 이름이 다르다(mysql 등). DriverManager 로 넘어간다
			} catch (ReflectiveOperationException e) {
				throw new SQLException("jdbc driver create error : " + driverClass, e);
			}

			if (driver != null) {
				Properties props = new Properties();
				if (username != null) {
					props.setProperty("user", username);
				}
				if (password != null) {
					props.setProperty("password", password);
				}
				Connection conn = driver.connect(url, props);
				if (conn != null) {
					return conn;
				}
			}
		}
		return DriverManager.getConnection(url, username, password);
	}
}
