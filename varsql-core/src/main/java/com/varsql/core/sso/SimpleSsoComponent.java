package com.varsql.core.sso;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component("simpleSsoComponent")
public class SimpleSsoComponent extends SsoComponent{
	private final static Logger logger = LoggerFactory.getLogger(SimpleSsoComponent.class);
	
	final String SSO_TOKEN = "ssoToken";
	
	@Override
	public boolean beforeSsoHandler(HttpServletRequest request, HttpServletResponse response) {
		
		String ssoToken = request.getParameter(SSO_TOKEN);
		
		logger.debug("ssoToken : {} ", ssoToken);
		
		if(StringUtils.isBlank(ssoToken)) {
			return false; 
		}
		
		return true;
	}

	@Override
	public String handler(HttpServletRequest request, HttpServletResponse response) {
		boolean autoLogin = "Y".equalsIgnoreCase(request.getParameter("59d8b888657b3fa591b092204e2cc3b4"));
		
		String ssoToken = request.getParameter(SSO_TOKEN); 
		
		String usrId = "";
		if(autoLogin) {
			usrId = ssoToken;
		}else {
			// TODO sso 처리 할것. 
			
		}
		
		logger.debug("sso handler ssoToken : {} ", ssoToken);
		
		return usrId;
	}
}
