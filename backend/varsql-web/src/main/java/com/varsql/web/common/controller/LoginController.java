package com.varsql.web.common.controller;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.ModelAndView;

import com.varsql.web.constants.SecurityConstants;

/**
 * 기존 화면 주소(/login, /lostPassword, /resetPassword)를 React 화면으로 보낸다.
 * JSP 화면은 없앴다. 로그인 처리(/login_check)와 비밀번호 재설정 API(/api/auth/**)는 그대로다.
 *
 * 2026. 12. 23. JSP 제거. 화면은 {컨텍스트}/app/** (React) 만 쓴다.
 */
@Controller
public class LoginController extends AbstractController {

	/** 로그인한 사용자가 와도 React 화면이 권한에 맞는 첫 화면으로 보낸다 */
	@RequestMapping(value = "/login", method = {RequestMethod.POST, RequestMethod.GET})
	public ModelAndView login() {
		return getRedirectModelAndView(SecurityConstants.APP_LOGIN_URL);
	}

	@GetMapping("/accessDenied")
	public ModelAndView accessDenied() {
		return getRedirectModelAndView(SecurityConstants.APP_LOGIN_URL);
	}

	@GetMapping("/lostPassword")
	public ModelAndView lostPassword() {
		return getRedirectModelAndView(SecurityConstants.APP_PATH + "/lost-password");
	}

	/** 예전 메일의 재설정 링크. 토큰 검사는 React 화면이 API 로 한다 */
	@GetMapping("/resetPassword")
	public ModelAndView resetPassword(@RequestParam(value = "token", required = true) String token) {
		return getRedirectModelAndView(SecurityConstants.APP_PATH + "/reset-password?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8));
	}
}
