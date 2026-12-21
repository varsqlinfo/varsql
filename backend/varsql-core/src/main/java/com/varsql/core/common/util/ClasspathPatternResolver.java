package com.varsql.core.common.util;

import java.io.IOException;
import java.net.JarURLConnection;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URL;
import java.net.URLConnection;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.jar.JarEntry;
import java.util.jar.JarFile;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.daracl.common.io.Resource;

/**
 * classpath 패턴(예: {@code classpath:config/db/changeset/h2/*.xml}, {@code classpath:preferences/*}{@code /*.xml})을
 * JDK API 만으로 찾는다.
 *
 * <p>daracl {@code PathMatchingResource} 는 Spring Boot 3.2+ 실행 war/jar 의 중첩 jar URL
 * ({@code jar:nested:/...war/!WEB-INF/lib/x.jar!/...})을 파일 경로로 바꾸려다 실패해 결과가 비어 있다.
 * 이 클래스는 {@link JarURLConnection} 으로 jar 항목을 읽으므로 일반 jar 와 Boot 중첩 jar 를 함께 처리한다.</p>
 *
 * <p>지원 패턴: {@code *}(경로 구분자 제외), {@code ?}, {@code **}(하위 경로 포함).</p>
 */
final class ClasspathPatternResolver {

	private static final Logger logger = LoggerFactory.getLogger(ClasspathPatternResolver.class);

	private static final String CLASSPATH_PREFIX = "classpath:";

	private ClasspathPatternResolver() {}

	/**
	 * @param pattern  classpath 패턴
	 * @param classLoader 찾을 class loader
	 * @return 찾은 자원(경로 순). 이 클래스가 처리하지 않는 패턴(classpath: 가 아니거나 wildcard 없음)이면 null
	 */
	static Resource[] resolve(String pattern, ClassLoader classLoader) throws IOException {
		if (pattern == null || !pattern.startsWith(CLASSPATH_PREFIX)) return null;

		String path = pattern.substring(CLASSPATH_PREFIX.length()).replace('\\', '/');
		while (path.startsWith("/")) path = path.substring(1);

		int wildcard = firstWildcard(path);
		if (wildcard < 0) return null;

		// wildcard 앞 디렉터리가 탐색 시작점
		String root = path.substring(0, path.lastIndexOf('/', wildcard) + 1);
		Pattern matcher = toRegex(path);

		Map<String, Resource> found = new LinkedHashMap<>();
		Enumeration<URL> roots = classLoader.getResources(root);
		while (roots.hasMoreElements()) {
			URL rootUrl = roots.nextElement();
			if ("file".equals(rootUrl.getProtocol())) {
				findInDirectory(rootUrl, root, matcher, found);
			} else {
				findInJar(rootUrl, root, matcher, found);
			}
		}

		List<Resource> result = new ArrayList<>(found.values());
		result.sort(Comparator.comparing(Resource::getPath));
		return result.toArray(new Resource[0]);
	}

	private static int firstWildcard(String path) {
		int star = path.indexOf('*');
		int question = path.indexOf('?');
		if (star < 0) return question;
		if (question < 0) return star;
		return Math.min(star, question);
	}

	/** glob → 정규식. ** 는 하위 경로 포함, * 와 ? 는 경로 구분자(/)를 넘지 않는다 */
	static Pattern toRegex(String glob) {
		StringBuilder regex = new StringBuilder();
		for (int i = 0; i < glob.length(); i++) {
			char ch = glob.charAt(i);
			if (ch == '*') {
				if (i + 1 < glob.length() && glob.charAt(i + 1) == '*') {
					regex.append(".*");
					i++;
					// "**/" 는 0개 이상의 디렉터리
					if (i + 1 < glob.length() && glob.charAt(i + 1) == '/') i++;
				} else {
					regex.append("[^/]*");
				}
			} else if (ch == '?') {
				regex.append("[^/]");
			} else {
				regex.append(Pattern.quote(String.valueOf(ch)));
			}
		}
		return Pattern.compile(regex.toString());
	}

	private static void findInDirectory(URL rootUrl, String root, Pattern matcher, Map<String, Resource> found) throws IOException {
		Path rootPath;
		try {
			rootPath = Paths.get(rootUrl.toURI());
		} catch (URISyntaxException | IllegalArgumentException e) {
			logger.debug("classpath directory skip : {}", rootUrl, e);
			return;
		}
		if (!Files.isDirectory(rootPath)) return;

		try (Stream<Path> files = Files.walk(rootPath)) {
			for (Path file : (Iterable<Path>) files::iterator) {
				if (!Files.isRegularFile(file)) continue;
				String entryPath = root + rootPath.relativize(file).toString().replace('\\', '/');
				if (matcher.matcher(entryPath).matches()) {
					URL url = file.toUri().toURL();
					found.putIfAbsent(url.toString(), new ClasspathUrlResource(url, entryPath));
				}
			}
		}
	}

	private static void findInJar(URL rootUrl, String root, Pattern matcher, Map<String, Resource> found) throws IOException {
		URLConnection connection = rootUrl.openConnection();
		if (!(connection instanceof JarURLConnection jarConnection)) {
			logger.debug("classpath root is not a jar : {}", rootUrl);
			return;
		}

		String urlText = rootUrl.toString();
		int separator = urlText.lastIndexOf("!/");
		if (separator < 0) return;
		String jarBase = urlText.substring(0, separator + 2);

		// 캐시하지 않고 열어 다 읽은 뒤 닫는다(캐시된 JarFile 은 jar 파일을 잠가 둔다)
		jarConnection.setUseCaches(false);
		try (JarFile jarFile = jarConnection.getJarFile()) {
			Enumeration<JarEntry> entries = jarFile.entries();
			while (entries.hasMoreElements()) {
				JarEntry entry = entries.nextElement();
				String name = entry.getName();
				if (entry.isDirectory() || !name.startsWith(root) || !matcher.matcher(name).matches()) continue;
				try {
					URL url = URI.create(jarBase + name).toURL();
					found.putIfAbsent(url.toString(), new ClasspathUrlResource(url, name));
				} catch (IllegalArgumentException e) {
					logger.warn("classpath jar entry url error : {}{}", jarBase, name, e);
				}
			}
		}
	}
}
