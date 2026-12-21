package com.varsql.web.common.i18n;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.MessageSource;
import org.springframework.context.NoSuchMessageException;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.servlet.LocaleResolver;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.web.constants.ResourceConfigConstants;

/**
 * 서버가 화면에 보내는 문구(header.resultMessage)의 다국어 처리. 문구는 nl/messages*.xml(ko / en / ja / zh)에서 찾는다.
 * 언어는 요청의 LocaleResolver(세션 → 로그인 사용자 언어 → Accept-Language) 값을 쓴다.
 * VarsqlUtils.failResult 처럼 정적 메서드에서도 쓰도록 bean 이 만들어질 때 정적 필드에 넣어 둔다.
 */
@Component
public class ServerMessages {

	/** {0} 같은 번호 자리와 {errorCode} 같은 이름 자리(기존 화면 메시지 형식) */
	private static final Pattern PLACEHOLDER = Pattern.compile("\\{([A-Za-z0-9_.]+)\\}");
	private static final Pattern BR = Pattern.compile("<br\\s*/?>", Pattern.CASE_INSENSITIVE);

	private static volatile MessageSource messageSource;
	private static volatile LocaleResolver localeResolver;

	public ServerMessages(@Qualifier(ResourceConfigConstants.APP_MESSAGE_SOURCE) MessageSource messageSource, LocaleResolver localeResolver) {
		ServerMessages.messageSource = messageSource;
		ServerMessages.localeResolver = localeResolver;
	}

	/** 지금 요청의 언어(지원 언어 ko / en / ja / zh 로 맞춘다) */
	public static Locale currentLocale() {
		RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
		if (attributes instanceof ServletRequestAttributes servletAttributes) {
			return currentLocale(servletAttributes.getRequest());
		}
		return LocaleConstants.parseLocaleString(LocaleContextHolder.getLocale().getLanguage());
	}

	/** 요청의 언어(filter / handler 처럼 MVC 밖에서) */
	public static Locale currentLocale(HttpServletRequest request) {
		Locale locale = localeResolver == null ? request.getLocale() : localeResolver.resolveLocale(request);
		return LocaleConstants.parseLocaleString(locale == null ? null : locale.getLanguage());
	}

	/** 지금 요청 언어의 문구. 키가 없으면 null */
	public static String get(String key, Object... args) {
		return messageSource == null ? null : get(currentLocale(), key, args);
	}

	/** 요청 언어의 문구. 키가 없으면 null */
	public static String get(HttpServletRequest request, String key, Object... args) {
		return messageSource == null ? null : get(currentLocale(request), key, args);
	}

	/** 지정 언어의 문구. 키가 없으면 null */
	public static String get(Locale locale, String key, Object... args) {
		if (messageSource == null || key == null || key.isBlank()) {
			return null;
		}
		try {
			// 인자 없이 읽어 MessageFormat(따옴표 처리)을 쓰지 않고, 자리는 format 으로 바꾼다
			return format(messageSource.getMessage(key, null, locale), args);
		} catch (NoSuchMessageException e) {
			return null;
		}
	}

	/** 키의 문구, 없으면 기본 문구 */
	public static String getOrDefault(String key, String defaultMessage, Object... args) {
		String message = get(key, args);
		return message == null ? defaultMessage : message;
	}

	/**
	 * 자리 바꾸기. {0}, {1} 은 그 번호의 인자, {errorCode} 같은 이름 자리는 앞에서부터 차례로 인자를 쓴다(인자가 없으면 그대로 둔다).
	 * 기존 화면(JS) 메시지의 \n 글자와 &lt;br/&gt; 는 줄바꿈으로 바꾼다.
	 */
	static String format(String pattern, Object... args) {
		if (pattern == null) {
			return null;
		}
		Object[] values = args == null ? new Object[0] : args;
		Matcher matcher = PLACEHOLDER.matcher(pattern);
		StringBuilder sb = new StringBuilder();
		int named = 0;
		while (matcher.find()) {
			String name = matcher.group(1);
			Integer index = name.chars().allMatch(Character::isDigit) ? Integer.valueOf(name) : (named < values.length ? named++ : null);
			String replacement = index != null && index < values.length ? String.valueOf(values[index]) : matcher.group();
			matcher.appendReplacement(sb, Matcher.quoteReplacement(replacement));
		}
		matcher.appendTail(sb);
		return BR.matcher(sb.toString().replace("\\n", "\n")).replaceAll("\n");
	}
}
