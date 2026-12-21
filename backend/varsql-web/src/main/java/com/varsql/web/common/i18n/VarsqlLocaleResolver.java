package com.varsql.web.common.i18n;

import java.util.Locale;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.util.StringUtils;
import org.springframework.web.servlet.i18n.SessionLocaleResolver;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.web.util.SecurityUtil;

/**
 * 요청 언어. 세션에 정한 언어(로그인 / 환경설정에서 바꾼 언어) → 로그인 사용자 언어 → Accept-Language(React 화면이 고른 언어) → 영어.
 * 지원 언어(ko / en / ja / zh)가 아니면 영어(기존 LocaleConstants 기본값)를 쓴다.
 */
public class VarsqlLocaleResolver extends SessionLocaleResolver {

	@Override
	protected Locale determineDefaultLocale(HttpServletRequest request) {
		if (SecurityUtil.isAuthenticated()) {
			Locale userLocale = SecurityUtil.loginInfo().getUserLocale();
			if (userLocale != null) {
				return LocaleConstants.parseLocaleString(userLocale.getLanguage());
			}
		}
		String acceptLanguage = request.getHeader("Accept-Language");
		return LocaleConstants.parseLocaleString(StringUtils.hasText(acceptLanguage) ? request.getLocale().getLanguage() : null);
	}
}
