package com.varsql.web.common.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.configuration.Configuration;
import com.varsql.web.common.service.UserCommonService;
import com.varsql.web.security.LoginUserInfo;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 인증 관련 REST API (React 화면).
 *
 * <ul>
 * <li>로그인: POST /login_check (form: vsql_login_id, vsql_login_password, X-Requested-With 헤더) → 로그인 사용자 정보 JSON</li>
 * <li>로그아웃: GET /logout (X-Requested-With 헤더) → JSON</li>
 * <li>현재 사용자: GET /api/auth/me</li>
 * <li>비밀번호 찾기(로그인 전): POST /api/auth/password/reset-mail, GET /api/auth/password/token-check, POST /api/auth/password/reset</li>
 * </ul>
 * 미로그인 상태의 /api 요청은 security entry point 가 header.resultCode 401 JSON 을 내려준다.
 *
 * 2026. 12. 19. 기존 LoginController 의 POST /lostPassword, /resetPassword 를 옮겼다.
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthApiController {

	private final UserCommonService userCommonService;

	@GetMapping("/me")
	public ResponseResult<?> me() {
		return ResponseResult.item(LoginUserInfo.of(SecurityUtil.loginInfo()));
	}

	/** 비밀번호 재설정 메일 발송. 파라미터: uid, uemail */
	/**
	 * 비밀번호 재설정 방식(EMAIL: 메일로 재설정, MANAGER: 관리자에게 요청). 로그인 화면이 "비밀번호 찾기" 표시 여부를 정한다.
	 */
	@GetMapping("/password/reset-mode")
	public ResponseResult<?> resetMode() {
		return ResponseResult.item(Configuration.getInstance().getPasswordResetMode().name());
	}

	@PostMapping("/password/reset-mail")
	public ResponseResult<?> lostPassword(@RequestParam(value = "uid", required = true) String uid
			, @RequestParam(value = "uemail", required = true) String uemail) throws Exception {
		// 메일 재설정 방식이 아니면 메일을 보내지 않는다(기존 화면은 링크만 숨겼다)
		if (!VarsqlConstants.PASSWORD_RESET_MODE.EMAIL.equals(Configuration.getInstance().getPasswordResetMode())) {
			return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN);
		}
		return userCommonService.sendPasswordMail(uid, uemail);
	}

	/** 메일의 재설정 token 이 유효한지. body.item: true / false */
	@GetMapping("/password/token-check")
	public ResponseResult<?> tokenCheck(@RequestParam(value = "token", required = true) String token) throws Exception {
		return ResponseResult.item(userCommonService.isValidToken(token));
	}

	/** 비밀번호 재설정. 파라미터: token, upw, confirmUpw */
	@PostMapping("/password/reset")
	public ResponseResult<?> resetPassword(@RequestParam(value = "token", required = true) String token
			, @RequestParam(value = "upw", required = true) String upw
			, @RequestParam(value = "confirmUpw", required = true) String confirmUpw) throws Exception {
		return userCommonService.resetPassword(token, upw, confirmUpw);
	}
}
