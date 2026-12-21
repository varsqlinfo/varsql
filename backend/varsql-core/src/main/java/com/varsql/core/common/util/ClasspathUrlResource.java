package com.varsql.core.common.util;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URISyntaxException;
import java.net.URL;
import java.net.URLConnection;

import com.daracl.common.io.AbstractResource;
import com.daracl.common.io.RESOURCE_TYPE;

/**
 * URL 로 읽는 classpath 자원(디렉터리 파일, jar 항목, Spring Boot 중첩 jar 항목).
 * {@link ClasspathPatternResolver} 가 만든다.
 */
final class ClasspathUrlResource extends AbstractResource {

	private final URL url;

	/** classpath 기준 경로(예: config/db/changeset/h2/1.0.0_create.xml) */
	private final String entryPath;

	ClasspathUrlResource(URL url, String entryPath) {
		this.url = url;
		this.entryPath = entryPath;
	}

	@Override
	public InputStream getInputStream() throws IOException {
		// 캐시하지 않으면 stream 을 닫을 때 jar 도 닫힌다(jar 파일을 잠가 두지 않음)
		URLConnection connection = url.openConnection();
		connection.setUseCaches(false);
		return connection.getInputStream();
	}

	@Override
	public boolean exists() {
		return true;
	}

	@Override
	public boolean isFile() {
		return "file".equals(url.getProtocol());
	}

	@Override
	public URL getURL() {
		return url;
	}

	@Override
	public URI getURI() throws IOException {
		try {
			return url.toURI();
		} catch (URISyntaxException e) {
			throw new IOException(e);
		}
	}

	/**
	 * 디렉터리 자원이면 실제 파일, jar 항목이면 classpath 경로만 담은 File(로그 출력용, 읽을 수 없음).
	 * 기존 호출부(로그에서 getFile().getPath())가 예외 없이 동작하도록 null 을 돌려주지 않는다.
	 */
	@Override
	public File getFile() throws IOException {
		if (isFile()) {
			return new File(getURI());
		}
		return new File(entryPath);
	}

	@Override
	public long length() throws IOException {
		URLConnection connection = url.openConnection();
		return connection.getContentLengthLong();
	}

	@Override
	public long lastModified() throws IOException {
		URLConnection connection = url.openConnection();
		return connection.getLastModified();
	}

	@Override
	public String getFileName() {
		return entryPath.substring(entryPath.lastIndexOf('/') + 1);
	}

	@Override
	public String getDescription() {
		return "classpath resource [" + entryPath + "] " + url;
	}

	@Override
	public String getPath() {
		return entryPath;
	}

	@Override
	public RESOURCE_TYPE getResourceType() {
		return RESOURCE_TYPE.CLASSPATH;
	}

	@Override
	public String toString() {
		return getDescription();
	}

	@Override
	public boolean equals(Object obj) {
		return obj instanceof ClasspathUrlResource other && url.toString().equals(other.url.toString());
	}

	@Override
	public int hashCode() {
		return url.toString().hashCode();
	}
}
