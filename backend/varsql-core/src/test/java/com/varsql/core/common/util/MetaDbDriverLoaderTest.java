package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.File;
import java.io.OutputStream;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.List;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;

import javax.tools.ToolProvider;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * 설치 화면에서 올린 내부 db 드라이버 jar 읽기.
 * 클래스 경로에 없는 드라이버(testdriver.FakeDriver, 실제 연결은 H2 에 맡긴다)를 jar 로 만들어 확인한다.
 */
public class MetaDbDriverLoaderTest {

	private static final String DRIVER_CLASS = "testdriver.FakeDriver";

	private static final String DRIVER_SOURCE = """
		package testdriver;
		public class FakeDriver implements java.sql.Driver {
			private final java.sql.Driver h2 = new org.h2.Driver();
			public java.sql.Connection connect(String url, java.util.Properties info) throws java.sql.SQLException {
				return acceptsURL(url) ? h2.connect(url.replace("jdbc:fake:", "jdbc:h2:"), info) : null;
			}
			public boolean acceptsURL(String url) { return url != null && url.startsWith("jdbc:fake:"); }
			public java.sql.DriverPropertyInfo[] getPropertyInfo(String url, java.util.Properties info) { return new java.sql.DriverPropertyInfo[0]; }
			public int getMajorVersion() { return 1; }
			public int getMinorVersion() { return 0; }
			public boolean jdbcCompliant() { return false; }
			public java.util.logging.Logger getParentLogger() { return java.util.logging.Logger.getGlobal(); }
		}
		""";

	/** 드라이버 클래스 하나가 든 jar 를 만든다 */
	static File createDriverJar(Path dir, String jarName) throws Exception {
		Path sourceDir = Files.createDirectories(dir.resolve("src/testdriver"));
		Path source = sourceDir.resolve("FakeDriver.java");
		Files.write(source, DRIVER_SOURCE.getBytes(StandardCharsets.UTF_8));
		Path classes = Files.createDirectories(dir.resolve("classes"));

		int result = ToolProvider.getSystemJavaCompiler().run(null, null, null
			, "-cp", System.getProperty("java.class.path"), "-d", classes.toString(), source.toString());
		assertEquals(0, result, "드라이버 컴파일");

		File jar = dir.resolve(jarName).toFile();
		try (OutputStream out = Files.newOutputStream(jar.toPath()); JarOutputStream jarOut = new JarOutputStream(out)) {
			jarOut.putNextEntry(new JarEntry("testdriver/FakeDriver.class"));
			jarOut.write(Files.readAllBytes(classes.resolve("testdriver/FakeDriver.class")));
			jarOut.closeEntry();
		}
		return jar;
	}

	/** jar 에 든 드라이버 클래스를 찾는다. 드라이버가 아닌 클래스 · 없는 클래스는 찾지 못한다 */
	@Test
	void findsDriverClassInJar(@TempDir Path dir) throws Exception {
		File jar = createDriverJar(dir, "fake-driver.jar");

		assertFalse(MetaDbDriverLoader.isDriverClass(DRIVER_CLASS, getClass().getClassLoader()));
		try (URLClassLoader loader = MetaDbDriverLoader.newClassLoader(List.of(jar))) {
			assertTrue(MetaDbDriverLoader.isDriverClass(DRIVER_CLASS, loader));
			assertFalse(MetaDbDriverLoader.isDriverClass("java.lang.String", loader));
			assertFalse(MetaDbDriverLoader.isDriverClass("no.such.Driver", loader));
			// 클래스 경로의 드라이버는 그대로 찾는다
			assertTrue(MetaDbDriverLoader.isDriverClass("org.h2.Driver", loader));
		}
	}

	/** 설치 경로의 jdbcDriver/meta 에 둔 jar 의 드라이버로 연결한다(DriverManager 에 등록되지 않은 드라이버) */
	@Test
	void connectsWithUploadedDriver(@TempDir Path dir) throws Exception {
		File driverDir = MetaDbDriverLoader.driverDir();
		File jar = new File(driverDir, "meta-loader-test-driver.jar");
		try {
			assertFalse(MetaDbDriverLoader.isAvailable(DRIVER_CLASS));

			Files.createDirectories(driverDir.toPath());
			Files.copy(createDriverJar(dir, "fake-driver.jar").toPath(), jar.toPath());
			MetaDbDriverLoader.reset();

			assertTrue(MetaDbDriverLoader.hasUploadedJars());
			assertTrue(MetaDbDriverLoader.isAvailable(DRIVER_CLASS));
			try (Connection conn = MetaDbDriverLoader.getConnection(DRIVER_CLASS, "jdbc:fake:mem:metaLoaderTest", "sa", "")) {
				assertTrue(conn.isValid(5));
			}
			// 클래스 경로의 드라이버도 같은 방법으로 연결한다
			try (Connection conn = MetaDbDriverLoader.getConnection("org.h2.Driver", "jdbc:h2:mem:metaLoaderTest2", "sa", "")) {
				assertTrue(conn.isValid(5));
			}
		} finally {
			// jar 를 닫아야 지울 수 있다(Windows)
			MetaDbDriverLoader.reset();
			Files.deleteIfExists(jar.toPath());
			MetaDbDriverLoader.reset();
		}
		assertFalse(MetaDbDriverLoader.isAvailable(DRIVER_CLASS));
	}
}
