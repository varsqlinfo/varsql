package com.varsql.web.security;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.security.core.GrantedAuthority;

/**
 * React(SPA) 에 내려주는 로그인 사용자 정보.
 * 로그인 성공(ajax) 응답과 현재 사용자 조회 API(/api/auth/me)가 같은 형식을 쓴다.
 * 비밀번호, DB 접속 정보 같은 내부 값은 넣지 않는다.
 */
public final class LoginUserInfo {

	private LoginUserInfo() {}

	public static Map<String, Object> of(User user) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("viewid", user.getViewid());
		item.put("uid", user.getUsername());
		item.put("fullname", user.getFullname());
		item.put("email", user.getEmail());
		item.put("locale", user.getUserLocale() == null ? null : user.getUserLocale().toLanguageTag());

		// AuthorityType 구현은 enum(AuthorityTypeImpl)이라 toString() 이 ADMIN, MANAGER, USER, GUEST 값이다
		String topAuthority = user.getTopAuthority() == null ? null : user.getTopAuthority().toString();
		item.put("topAuthority", topAuthority);
		// 기존 화면 기준 첫 화면 경로(참고용). React 는 topAuthority 로 첫 화면을 정한다
		item.put("mainPage", user.getTopAuthority() == null ? null : user.getTopAuthority().mainPage());

		List<String> roles = new ArrayList<>();
		if (user.getAuthorities() != null) {
			for (GrantedAuthority authority : user.getAuthorities()) {
				roles.add(authority.getAuthority());
			}
		}
		item.put("roles", roles);
		return item;
	}
}
