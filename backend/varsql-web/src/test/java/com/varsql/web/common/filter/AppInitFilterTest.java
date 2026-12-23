package com.varsql.web.common.filter;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 설치 전(setup 모드) 필터: 설치 경로만 통과, ajax 는 JSON, 화면 요청은 React 설치 화면(/app/setup)으로 redirect.
 */
class AppInitFilterTest {

	private final AppInitFilter filter = new AppInitFilter();

	private MockHttpServletRequest request(String path, boolean ajax) {
		MockHttpServletRequest request = new MockHttpServletRequest("GET", "/varsql" + path);
		request.setContextPath("/varsql");
		request.setServletPath(path);
		if (ajax) request.addHeader("X-Requested-With", "XMLHttpRequest");
		return request;
	}

	@Test
	void setupPathsPass() throws Exception {
		for (String path : new String[] {"/api/setup", "/api/setup/install", "/app/setup", "/app/assets/a.js"}) {
			MockFilterChain chain = new MockFilterChain();
			filter.doFilter(request(path, true), new MockHttpServletResponse(), chain);
			assertNotNull(chain.getRequest(), "통과해야 함 : " + path);
		}
	}

	@Test
	void ajaxGetsSetupRequiredJson() throws Exception {
		MockFilterChain chain = new MockFilterChain();
		MockHttpServletResponse response = new MockHttpServletResponse();
		filter.doFilter(request("/api/auth/me", true), response, chain);

		assertNull(chain.getRequest());
		JsonNode json = new ObjectMapper().readTree(response.getContentAsString());
		assertEquals(ResultStatusCode.PRECONDITION_FAILED.getCode(), json.at("/header/resultCode").asInt());
		assertEquals(AppInitFilter.SETUP_REQUIRED_MESSAGE_CODE, json.at("/header/messageCode").asText());
	}

	@Test
	void pageRedirectsToSetup() throws Exception {
		MockFilterChain chain = new MockFilterChain();
		MockHttpServletResponse response = new MockHttpServletResponse();
		filter.doFilter(request("/login", false), response, chain);

		assertNull(chain.getRequest());
		assertEquals("/varsql/app/setup", response.getRedirectedUrl());
	}
}
