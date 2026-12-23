package com.varsql.web.security;

import com.varsql.web.constants.SecurityConstants;
import com.daracl.common.app.beans.ResponseResult;

import java.io.IOException;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.stereotype.Component;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.web.constants.HttpHeaderConstants;
import com.varsql.web.constants.HttpSessionConstants;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.utils.StringUtils;

/**
 *
 * @FileName  : VarsqlAuthenticationLogoutSuccessHandler.java
 * @프로그램 설명 : 로그아웃 success handler
 * @Date      : 2019. 9. 21.
 * @작성자      : ytkim
 * @변경이력 :
 */
@Component
public class VarsqlAuthenticationLogoutSuccessHandler implements LogoutSuccessHandler {
	private final Logger logger = LoggerFactory.getLogger(VarsqlAuthenticationLogoutSuccessHandler.class);

	@Override
	public void onLogoutSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
			throws IOException, ServletException {
		
		String viewPage = request.getParameter("viewPage"); 
		
		if (authentication != null && authentication.getDetails() != null) {
			try {
				request.getSession().invalidate();
			} catch (Exception e) {
				logger.error("VarsqlAuthenticationLogoutSuccessHandler  onLogoutSuccess " , e.getMessage() , e);
			}
		}
		
		String locale = response.getHeader(HttpHeaderConstants.LOCALE); 
		
		String paramLocale = "";
		if(!StringUtils.isBlank(locale)) {
			paramLocale="?locale="+ LocaleConstants.parseLocaleString(response.getHeader(HttpHeaderConstants.LOCALE));
		}
		
		response.setStatus(HttpServletResponse.SC_OK);

		// React(SPA) 로그아웃: 이동 대신 JSON 응답
		if(VarsqlUtils.isAjaxRequest(request)) {
			VarsqlUtils.writeJson(response, ResponseResult.ok());
			return;
		}
		
		if(!StringUtils.isBlank(viewPage)) {
			response.sendRedirect(request.getContextPath() + viewPage);
		}else {
			response.sendRedirect(request.getContextPath() + SecurityConstants.APP_LOGIN_URL + paramLocale);
		}

		
	}
}