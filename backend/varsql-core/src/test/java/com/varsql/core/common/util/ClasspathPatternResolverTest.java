package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.jar.JarEntry;
import java.util.jar.JarOutputStream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.daracl.common.io.Resource;

/**
 * classpath 패턴 찾기: 디렉터리와 jar(실행 war 의 중첩 jar 와 같은 JarURLConnection 경로)를 함께 확인한다.
 */
class ClasspathPatternResolverTest {

	@TempDir
	Path temp;

	private Path jar(String... entries) throws Exception {
		Path jar = temp.resolve("sample.jar");
		try (JarOutputStream out = new JarOutputStream(Files.newOutputStream(jar))) {
			for (String entry : entries) {
				out.putNextEntry(new JarEntry(entry));
				if (!entry.endsWith("/")) out.write(("content:" + entry).getBytes(StandardCharsets.UTF_8));
				out.closeEntry();
			}
		}
		return jar;
	}

	private static String[] paths(Resource[] resources) {
		return Arrays.stream(resources).map(Resource::getPath).toArray(String[]::new);
	}

	@Test
	void findsJarEntries() throws Exception {
		Path jar = jar("zzchange/", "zzchange/h2/", "zzchange/h2/1.0.0_create.xml", "zzchange/h2/1.0.1_update.xml",
				"zzchange/h2/readme.txt", "zzchange/h2/sub/2.0.0_x.xml", "zzchange/mysql/1.0.0_create.xml",
				// Gradle / Boot 가 만드는 jar 처럼 디렉터리 항목을 둔다(ClassLoader.getResources(디렉터리)가 이 항목으로 찾는다)
				"zzpref/", "zzpref/a/", "zzpref/a/one.xml", "zzpref/b/", "zzpref/b/two.xml", "zzpref/top.xml");

		try (URLClassLoader loader = new URLClassLoader(new URL[] {jar.toUri().toURL()}, null)) {
			Resource[] h2 = ClasspathPatternResolver.resolve("classpath:zzchange/h2/*.xml", loader);
			assertArrayEquals(new String[] {"zzchange/h2/1.0.0_create.xml", "zzchange/h2/1.0.1_update.xml"}, paths(h2));
			assertEquals("1.0.0_create.xml", h2[0].getFileName());
			try (InputStream in = h2[0].getInputStream()) {
				assertEquals("content:zzchange/h2/1.0.0_create.xml", new String(in.readAllBytes(), StandardCharsets.UTF_8));
			}
			assertFalse(h2[0].isFile());

			// 한 단계 디렉터리 wildcard
			assertArrayEquals(new String[] {"zzpref/a/one.xml", "zzpref/b/two.xml"}, paths(ClasspathPatternResolver.resolve("classpath:zzpref/*/*.xml", loader)));

			// ** 는 하위 경로 포함
			assertArrayEquals(new String[] {"zzchange/h2/1.0.0_create.xml", "zzchange/h2/1.0.1_update.xml", "zzchange/h2/sub/2.0.0_x.xml"},
					paths(ClasspathPatternResolver.resolve("classpath:zzchange/h2/**/*.xml", loader)));
		}
	}

	@Test
	void findsDirectoryEntries() throws Exception {
		Path root = temp.resolve("classes");
		Files.createDirectories(root.resolve("zzconv"));
		for (String name : new String[] {"H2DataType.json", "MysqlDataType.json", "other.json"}) {
			try (OutputStream out = Files.newOutputStream(root.resolve("zzconv").resolve(name))) {
				out.write(name.getBytes(StandardCharsets.UTF_8));
			}
		}

		try (URLClassLoader loader = new URLClassLoader(new URL[] {root.toUri().toURL()}, null)) {
			Resource[] resources = ClasspathPatternResolver.resolve("classpath:zzconv/*DataType.json", loader);
			assertArrayEquals(new String[] {"zzconv/H2DataType.json", "zzconv/MysqlDataType.json"}, paths(resources));
			assertTrue(resources[0].isFile());
			assertEquals("H2DataType.json", resources[0].getFile().getName());
		}
	}

	@Test
	void notHandledPatterns() throws Exception {
		ClassLoader loader = getClass().getClassLoader();
		assertNull(ClasspathPatternResolver.resolve("classpath:db/ext/H2Mapper.xml", loader));
		assertNull(ClasspathPatternResolver.resolve("file:/tmp/*.xml", loader));
	}

	/** 실제 core 자원(테스트 classpath)도 찾는다 */
	@Test
	void findsCoreResources() throws Exception {
		Resource[] changesets = ResourceUtils.getResources("classpath:config/db/changeset/h2/*.xml");
		assertTrue(changesets.length > 0, "h2 changeset");
		Resource[] preferences = ResourceUtils.getResources("classpath:preferences/*/*.xml");
		assertTrue(preferences.length > 0, "preferences");
	}
}
