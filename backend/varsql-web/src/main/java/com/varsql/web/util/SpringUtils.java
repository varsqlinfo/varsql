package com.varsql.web.util;

import java.util.Arrays;

import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.util.matcher.RegexRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Spring Security 요청 매처 도우미.
 *
 * Spring Security 6.5 부터 AntPathRequestMatcher 는 폐기 예정이므로 PathPattern 기반 매처를 쓴다.
 * PathPattern 은 '**' 를 패턴 끝에서만 허용하므로, 중간에 '**' 가 있는 Ant 패턴(예: /**&#47;favicon.ico)은
 * 같은 의미의 정규식 매처로 바꾼다.
 */
public final class SpringUtils {

	private SpringUtils() {}

	public static RequestMatcher[] toAntPathMatchers(String... patterns) {
		return Arrays.stream(patterns)
			.map(SpringUtils::toMatcher)
			.toArray(RequestMatcher[]::new);
	}

	public static RequestMatcher toMatcher(String pattern) {
		int idx = pattern.indexOf("/**/");
		if (idx > -1) {
			return new RegexRequestMatcher(antToRegex(pattern), null);
		}
		return PathPatternRequestMatcher.withDefaults().matcher(pattern);
	}

	/**
	 * '/**&#47;' 를 포함한 Ant 패턴을 정규식으로 바꾼다. (예: /**&#47;favicon.ico → ^(/.*)?/favicon\.ico$)
	 */
	static String antToRegex(String pattern) {
		StringBuilder sb = new StringBuilder("^");
		String[] parts = pattern.split("/\\*\\*/", -1);
		for (int i = 0; i < parts.length; i++) {
			if (i > 0) {
				sb.append("(/.*)?/");
			}
			sb.append(segmentToRegex(parts[i]));
		}
		return sb.append("(\\?.*)?$").toString();
	}

	private static String segmentToRegex(String segment) {
		StringBuilder sb = new StringBuilder();
		for (char ch : segment.toCharArray()) {
			switch (ch) {
				case '*' -> sb.append("[^/]*");
				case '?' -> sb.append("[^/]");
				default -> {
					if ("\\.[]{}()+-^$|".indexOf(ch) > -1) {
						sb.append('\\');
					}
					sb.append(ch);
				}
			}
		}
		return sb.toString();
	}
}
