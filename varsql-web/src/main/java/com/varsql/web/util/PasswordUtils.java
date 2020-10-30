package com.varsql.web.util;

import org.springframework.security.crypto.password.PasswordEncoder;

import com.varsql.web.constants.ResourceConfigConstants;

public final class PasswordUtils {
	
	
	public static String encode (String pw) {
		return ((PasswordEncoder)BeanUtils.getBean(ResourceConfigConstants.APP_PASSWORD_ENCODER)).encode(pw);
	}
	
	public static String decode (String pw) {
		return pw; 
	}
}
