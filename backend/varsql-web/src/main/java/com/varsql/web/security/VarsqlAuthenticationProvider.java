package com.varsql.web.security;

import java.util.HashMap;
import java.util.Map;

import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Component;

import com.varsql.web.exception.BlockingUserException;

import org.springframework.beans.factory.ObjectProvider;
import com.varsql.core.configuration.Configuration;

@Component
public class VarsqlAuthenticationProvider implements AuthenticationProvider {

	private final UserService userService;

	/** 로그인 추가 인증(OTP). 전역 설정이 켜져 있을 때만 쓴다 */
	private final ObjectProvider<LoginOtpService> otpService;

	public VarsqlAuthenticationProvider(UserService userService, ObjectProvider<LoginOtpService> otpService) {
		this.userService = userService;
		this.otpService = otpService;
	}

	@Override
	public Authentication authenticate(Authentication authentication) throws AuthenticationException {

		String username = authentication.getName();
		String password = (String) authentication.getCredentials();

		Map<String, String> userInfo = new HashMap<String,String>();

		userInfo.put("username", username);
		userInfo.put("password", password);

		User user;

		if(authentication instanceof SsoAuthToken) {
			user = userService.loadUserByUsername(username , password, true);
		}else {
			user = userService.loadUserByUsername(username , password);
		}

		if (user == null) {
			throw new BadCredentialsException("Username not match. : '"+ username+"'");
		}

		if(user.isBlockYn()){
			throw new BlockingUserException("block user : '"+ username+"'");
		}

		// 추가 인증(OTP). SSO 는 SSO 쪽에서 신원을 확인하므로 거치지 않는다
		if (!(authentication instanceof SsoAuthToken) && Configuration.getInstance().isLoginOtpEnabled()) {
			// 세션과 OTP 파라미터를 읽을 수 없는 로그인(HTTP Basic 등)은 비밀번호만으로 통과시키지 않는다
			if (!(authentication.getDetails() instanceof LoginOtpService.Details details)) {
				throw new BadCredentialsException("OTP required");
			}
			LoginOtpService.Next next = otpService.getObject().verify(user, details.takeRequest());
			if (next != null) throw new LoginOtpService.Required(next);
		}

		return new UsernamePasswordAuthenticationToken(user, "", user.getAuthorities());
	}

	public boolean supports(Class<?> arg0) {
		return true;
	}

}
