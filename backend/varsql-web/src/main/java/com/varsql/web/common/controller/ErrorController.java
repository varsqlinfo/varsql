package com.varsql.web.common.controller;

import java.io.IOException;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;

import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.web.constants.SecurityConstants;
import com.varsql.web.util.VarsqlUtils;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 오류 응답. 화면(JSP)이 없으므로 JSON 으로 답한다.
 * 서블릿 오류 페이지(404 / 403 / 500), 예외 처리기, 보안 처리기가 /error/{이름} 으로 넘긴다.
 *
 * 브라우저가 없는 주소를 직접 열었으면(예전 화면 주소 /user, /manager …) 같은 경로의 React 화면으로 보낸다.
 *
 * 2026. 12. 23. JSP 제거.
 */
@Controller
@RequestMapping("/error")
public class ErrorController {

	private static final Set<String> FORBIDDEN_NAMES = Set.of("error403", "page403csrf", "blockingUser", "blockingDatabase", "invalidDatabase", "invalidToken");

	/** React 화면으로 보내지 않는 경로(API, 화면 자신, 오류, 웹소켓) */
	private static final String[] NOT_SCREEN_PREFIX = {"/api/", "/app/", "/error/", "/ws/"};

	@RequestMapping(value = {"", "/", "/{name}"})
	public void error(@PathVariable(name = "name", required = false) String name, HttpServletRequest request, HttpServletResponse response) throws IOException {
		String errorName = name == null ? "error500" : name;
		HttpStatus status = statusOf(errorName);

		if(status == HttpStatus.NOT_FOUND) {
			String screenPath = screenPath(request);
			if(screenPath != null) {
				response.sendRedirect(request.getContextPath() + SecurityConstants.APP_PATH + screenPath);
				return;
			}
		}

		ResultStatusCode resultCode = status == HttpStatus.NOT_FOUND ? ResultStatusCode.NOT_FOUND
			: status == HttpStatus.FORBIDDEN ? ResultStatusCode.FORBIDDEN : ResultStatusCode.ERROR;

		VarsqlUtils.writeJson(response, ResponseResult.of(ResponseHeader.builder()
			.status(status.value())
			.resultCode(resultCode)
			.resultMessage(errorName)
			.build(), null), status.value());
	}

	private static HttpStatus statusOf(String errorName) {
		if("error404".equals(errorName)) {
			return HttpStatus.NOT_FOUND;
		}
		return FORBIDDEN_NAMES.contains(errorName) ? HttpStatus.FORBIDDEN : HttpStatus.INTERNAL_SERVER_ERROR;
	}

	/**
	 * 브라우저가 화면을 열려고 한 요청이면 원래 경로(컨텍스트 제외), 아니면 null
	 */
	private static String screenPath(HttpServletRequest request) {
		if(!"GET".equalsIgnoreCase(request.getMethod()) || VarsqlUtils.isAjaxRequest(request)) {
			return null;
		}

		String accept = request.getHeader("Accept");
		if(accept == null || !accept.contains("text/html")) {
			return null;
		}

		Object uri = request.getAttribute(RequestDispatcher.FORWARD_REQUEST_URI);
		if(uri == null) {
			uri = request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI);
		}
		if(uri == null) {
			return null;
		}

		String path = uri.toString();
		String contextPath = request.getContextPath();
		if(!contextPath.isEmpty() && path.startsWith(contextPath)) {
			path = path.substring(contextPath.length());
		}

		// 파일(확장자가 있는 주소)이나 화면이 아닌 경로는 보내지 않는다
		String withSlash = path.endsWith("/") ? path : path + "/";
		for (String prefix : NOT_SCREEN_PREFIX) {
			if(withSlash.startsWith(prefix)) {
				return null;
			}
		}
		if(path.isEmpty() || path.contains("..") || path.contains("//") || path.substring(path.lastIndexOf('/') + 1).contains(".")) {
			return null;
		}

		return path;
	}
}
