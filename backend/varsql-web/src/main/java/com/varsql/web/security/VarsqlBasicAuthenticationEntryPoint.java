package com.varsql.web.security;

import java.io.IOException;
import java.io.Writer;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.www.BasicAuthenticationEntryPoint;
import org.springframework.stereotype.Component;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: VarsqlBasicAuthenticationEntryPoint.java
* @desc		: BasicAuthenticationEntryPoint configuration
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Component
public class VarsqlBasicAuthenticationEntryPoint extends BasicAuthenticationEntryPoint {

	private final Logger logger = LoggerFactory.getLogger(VarsqlBasicAuthenticationEntryPoint.class);

	@Override
	public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException authEx)
			throws IOException {

		// 로그인하지 않은(세션이 끝난) 요청은 흔한 일이라 한 줄만 남긴다.
		// 쿠키 · 헤더에는 세션 ID 와 CSRF 토큰이 들어 있어 로그에 남기지 않는다. 스택은 늘 같은 필터 체인이라 남기지 않는다.
		logger.warn("unauthenticated request : {} {}, ip : {}, message : {}", request.getMethod(), request.getRequestURI(), request.getRemoteAddr(), authEx.getMessage());

		// WebSocket 연결 요청(실시간 알림)은 화면이 아니므로 401 만 돌려준다. 화면 쪽은 간격을 늘려 가며 다시 연결한다
		if ("websocket".equalsIgnoreCase(request.getHeader("Upgrade"))) {
			response.setStatus(HttpStatus.UNAUTHORIZED.value());
			return ;
		}

		response.addHeader("WWW-Authenticate", "Basic realm=" + getRealmName());
		//response.setStatus(HttpServletResponse.SC_FORBIDDEN);

		if(VarsqlUtils.isAjaxRequest(request)){

			ResponseResult result = ResponseResult.ok();
			response.setContentType(VarsqlConstants.JSON_CONTENT_TYPE);
			response.setStatus(HttpStatus.OK.value());
			result = VarsqlUtils.failResult(ResultStatusCode.PRECONDITION_FAILED);

			try (Writer writer= response.getWriter()){
				writer.write(DaraclUtils.objectToJsonString(result));
			} catch (IOException e) {
				logger.error("exceptionRequestHandle Cause :" + e.getMessage() ,e);
			}
		}else{

			try {
				RequestDispatcher dispatcher = request.getRequestDispatcher("/error/invalidToken");
				dispatcher.forward(request, response);
			} catch (ServletException | IOException e1) {
				logger.error("commence Cause :" + e1.getMessage() ,e1);
			}
		}

		//response.sendError(HttpStatus.UNAUTHORIZED.value(), HttpStatus.UNAUTHORIZED.getReasonPhrase());
	}

	@Override
	public void afterPropertiesSet() {
		setRealmName("varsql");
		super.afterPropertiesSet();
	}
}