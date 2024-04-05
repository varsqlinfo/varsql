package com.varsql.test;

import java.io.OutputStream;
import java.io.Writer;

import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.CsrfRequestPostProcessor;
import org.springframework.test.web.servlet.ResultHandler;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.result.StatusResultMatchers;

@AutoConfigureMockMvc
public abstract class BaseControllerTestCase {
	public MockHttpServletRequestBuilder get(String url) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(url);
	}
	
	public MockHttpServletRequestBuilder get(String url, Object ...uriVars) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(url, uriVars);
	}
	
	public MockHttpServletRequestBuilder post(String url) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url);
	}
	
	public MockHttpServletRequestBuilder post(String url, Object ...uriVars) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url, uriVars);
	}
	
	public ResultHandler print() {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print();
	}
	
	public ResultHandler print(OutputStream stream) {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print(stream);
	}
	
	public ResultHandler print(Writer writer) {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print(writer);
	}
	
	public StatusResultMatchers status() {
		return org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();
	}
	public CsrfRequestPostProcessor csrf() {
		return SecurityMockMvcRequestPostProcessors.csrf();
	}


}
