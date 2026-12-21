package com.varsql.core.sql.util;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * JDBC URL / 접속 옵션 검증.
 *
 * <p>JDBC 드라이버의 일부 옵션은 접속만 해도 서버 파일을 읽거나 쓰고, 임의 클래스나 스크립트를 실행한다.
 * (예: H2 {@code INIT=RUNSCRIPT FROM 'http://..'}, MySQL {@code allowLoadLocalInfile}/{@code autoDeserialize},
 * PostgreSQL {@code socketFactory}/{@code sslfactory}) 이런 옵션이 URL 이나 접속 옵션에 들어 있으면 접속하지 않는다.</p>
 *
 * <p>DB 연결 등록 / 테스트, 커넥션 풀 생성 직전에 호출한다. 서버 IP, DB 명처럼 URL 형식에 끼워 넣는 값으로
 * 옵션을 덧붙이는 경우도 최종 URL 을 검사하므로 함께 막힌다.</p>
 */
public final class JdbcUrlValidator {

	/**
	 * 막는 옵션 이름(소문자). URL 의 {@code ;name=} / {@code ?name=} / {@code &name=} 형태와 접속 옵션 key 를 검사한다.
	 */
	static final List<String> FORBIDDEN_OPTIONS = List.of(
		// H2 : 접속 시 SQL / 스크립트 실행
		"init",
		// MySQL / MariaDB : 로컬 파일 읽기, 역직렬화, 임의 클래스 로드
		"allowloadlocalinfile", "allowloadlocalinfileinpath", "allowurlinlocalinfile", "allowlocalinfile",
		"autodeserialize", "queryinterceptors", "statementinterceptors", "exceptioninterceptors",
		"connectionlifecycleinterceptors", "authenticationplugins", "propertiestransform", "socketfactory",
		// PostgreSQL : 임의 클래스 로드, 서버 파일 쓰기
		"socketfactoryarg", "sslfactory", "sslfactoryarg", "sslhostnameverifier", "sslpasswordcallback",
		"authenticationpluginclassname", "loggerfile"
	);

	/** 옵션 값에 들어 있으면 막는 문자열(소문자). 외부 JNDI / LDAP / RMI 조회로 원격 클래스 로드가 가능하다 */
	static final List<String> FORBIDDEN_VALUES = List.of("jndi:", "ldap://", "ldaps://", "rmi://");

	/** 값 검사를 하지 않는 계정 옵션 */
	private static final List<String> CREDENTIAL_OPTIONS = List.of("user", "password");

	private static final List<Pattern> FORBIDDEN_OPTION_PATTERNS = FORBIDDEN_OPTIONS.stream()
		.map(name -> Pattern.compile("(^|[;?&:\\s])" + Pattern.quote(name) + "\\s*="))
		.toList();

	private JdbcUrlValidator() {}

	/**
	 * URL 과 접속 옵션을 검사한다.
	 *
	 * @param url JDBC URL
	 * @param options 접속 옵션(user / password 등). null 이면 URL 만 검사한다
	 * @throws IllegalArgumentException 막는 옵션이 들어 있는 경우
	 */
	public static void validate(String url, Map<?, ?> options) {
		validateUrl(url);

		if (options == null) {
			return;
		}

		options.forEach((key, value) -> {
			String optionName = normalize(String.valueOf(key));
			if (FORBIDDEN_OPTIONS.contains(optionName.trim())) {
				throw new IllegalArgumentException("jdbc connection option is not allowed : " + key);
			}
			// 계정 / 비밀번호 값은 드라이버 옵션이 아니므로 검사하지 않는다. 값 자체는 메시지에 남기지 않는다
			if (CREDENTIAL_OPTIONS.contains(optionName.trim())) {
				return;
			}
			if (value != null && containsForbiddenValue(normalize(String.valueOf(value)))) {
				throw new IllegalArgumentException("jdbc connection option value is not allowed : " + key);
			}
		});
	}

	public static void validateUrl(String url) {
		if (url == null || url.isBlank()) {
			return;
		}

		String normalizedUrl = normalize(url);

		for (int i = 0; i < FORBIDDEN_OPTIONS.size(); i++) {
			if (FORBIDDEN_OPTION_PATTERNS.get(i).matcher(normalizedUrl).find()) {
				throw new IllegalArgumentException("jdbc url option is not allowed : " + FORBIDDEN_OPTIONS.get(i));
			}
		}

		if (containsForbiddenValue(normalizedUrl)) {
			throw new IllegalArgumentException("jdbc url contains a remote lookup : " + url);
		}
	}

	private static boolean containsForbiddenValue(String normalizedValue) {
		return FORBIDDEN_VALUES.stream().anyMatch(normalizedValue::contains);
	}

	/**
	 * 소문자로 바꾸고 URL 인코딩(%3D 등)을 풀어서 비교한다. 인코딩으로 옵션 이름을 숨기는 경우를 막기 위해서다.
	 */
	private static String normalize(String value) {
		String decoded = value;
		try {
			decoded = URLDecoder.decode(value.replace("+", "%2B"), StandardCharsets.UTF_8);
		} catch (IllegalArgumentException e) {
			// 잘못된 % 인코딩은 원문 그대로 검사한다
		}
		return decoded.toLowerCase(Locale.ROOT);
	}
}
