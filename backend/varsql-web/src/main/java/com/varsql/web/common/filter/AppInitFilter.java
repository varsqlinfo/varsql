package com.varsql.web.common.filter;

import java.io.IOException;
import java.io.Writer;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import com.varsql.web.configuration.SecurityConfigurer;
import com.varsql.web.constants.SecurityConstants;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.util.SpringUtils;
import com.varsql.web.util.VarsqlUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: VarsqlSsoFilter.java
* @desc		: VarsqlSsoFilter
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2019. 1. 16. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class AppInitFilter extends OncePerRequestFilter {
	
	private final Logger logger = LoggerFactory.getLogger(AppInitFilter.class);

	/** 설치 전 ajax 요청에 내려주는 header.messageCode. React 화면은 이 값을 받으면 설치 화면으로 이동한다 */
	public static final String SETUP_REQUIRED_MESSAGE_CODE = "app.setup.required";
	
	/** war 에 React 화면(classpath:/static/app/index.html)이 있는지 */
	static final boolean REACT_APP_BUNDLED = new ClassPathResource("static/app/index.html").exists();

	private OrRequestMatcher setupMatcher = new OrRequestMatcher(
		SpringUtils.toAntPathMatchers(SecurityConstants.WEB_RESOURCES,"/setup","/i18nMessage","/setup/**","/api/setup/**","/app/**")
	);
	

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
			throws ServletException, IOException {
		
		logger.info("request uri {}", request.getRequestURI() );

		if (!setupMatcher.matcher(request).isMatch()) {
			// ajax(API) 요청은 redirect 대신 JSON 으로 설치 필요를 알린다
			if (VarsqlUtils.isAjaxRequest(request)) {
				response.setStatus(HttpStatus.OK.value());
				response.setContentType(VarsqlConstants.JSON_CONTENT_TYPE);
				try (Writer writer = response.getWriter()) {
					writer.write(DaraclUtils.objectToJsonString(VarsqlUtils.failResult(ResultStatusCode.PRECONDITION_FAILED, SETUP_REQUIRED_MESSAGE_CODE, null)));
				}
				return;
			}
			HttpServletRequest httpRequest = (HttpServletRequest) request;
			HttpServletResponse httpResponse = (HttpServletResponse) response;
			try {
				// React 화면이 war 에 들어 있으면 React 설치 화면으로, 아니면 기존 설치 화면으로
				httpResponse.sendRedirect(httpRequest.getContextPath() + (REACT_APP_BUNDLED ? "/app/setup" : "/setup"));
				return;
			} catch (Exception e) {
				throw e;
			}
		}
		filterChain.doFilter(request, response);
	}

}