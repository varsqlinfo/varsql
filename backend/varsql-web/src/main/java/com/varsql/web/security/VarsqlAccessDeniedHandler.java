package com.varsql.web.security;

import java.io.IOException;
import java.io.Writer;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;

@Component
public class VarsqlAccessDeniedHandler implements AccessDeniedHandler {
	private String accessDeniedUrl;
	private String csrfDeniedUrl;

	private final Logger logger = LoggerFactory.getLogger(VarsqlAccessDeniedHandler.class);

	public VarsqlAccessDeniedHandler() {
	}

	public VarsqlAccessDeniedHandler(String accessDeniedUrl) {
		this(accessDeniedUrl , "");
	}
	public VarsqlAccessDeniedHandler(String accessDeniedUrl  , String csrfDeniedUrl) {
		this.accessDeniedUrl = accessDeniedUrl;
		this.csrfDeniedUrl = accessDeniedUrl;
	}

	@Override
	public void handle(HttpServletRequest request, HttpServletResponse response,
			AccessDeniedException accessDeniedException) throws IOException, ServletException {

		if(VarsqlUtils.isAjaxRequest(request)){

			response.setContentType(VarsqlConstants.JSON_CONTENT_TYPE);
			response.setStatus(HttpStatus.OK.value());

			ResponseResult result = ResponseResult.ok();

			if(SecurityUtil.isAuthenticated()){
				if (accessDeniedException instanceof CsrfException && !response.isCommitted()) {
					result = VarsqlUtils.failResult(ResultStatusCode.PRECONDITION_FAILED);
				}else{
					result = VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN);
				}
			}else{
				result = VarsqlUtils.failResult(ResultStatusCode.LOGIN_INVALID);
			}

			try (Writer writer = response.getWriter()){
				writer.write(DaraclUtils.objectToJsonString(result));
			} catch (IOException e) {
				logger.error("VarsqlAccessDeniedHandler " ,e);
			}
		}else{
			if (accessDeniedException instanceof CsrfException && !response.isCommitted()) {
	            Cookie cookie = new Cookie("CSRF-TOKEN", "");
	            cookie.setMaxAge(0);
	            cookie.setPath("/");
	            response.addCookie(cookie);
	            response.sendRedirect(request.getContextPath()+csrfDeniedUrl);
	        }else{
	        	response.sendRedirect(request.getContextPath()+accessDeniedUrl);
	        }
		}
	}

	public String getAccessDeniedUrl() {
		return accessDeniedUrl;
	}

	public void setAccessDeniedUrl(String accessDeniedUrl) {
		this.accessDeniedUrl = accessDeniedUrl;
	}
}