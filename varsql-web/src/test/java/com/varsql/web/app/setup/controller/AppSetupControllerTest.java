package com.varsql.web.app.setup.controller;




import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.varsql.test.BaseControllerTestCase;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.vartech.common.utils.VartechUtils;


class AppSetupControllerTest extends BaseControllerTestCase{

	@Autowired
	private MockMvc mockMvc;

	@Test
	void installTest() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().id("adminid").name("admin name").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().build());
		
		mockMvc.perform(postCsrfAuth("/setup/install").contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
				.andExpect(status().is2xxSuccessful());
	}
	
	@Test
	void installTest2() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().name("admin").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().build());
		
		mockMvc.perform(getCsrfAuth("/asdf").contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
		.andExpect(status().is2xxSuccessful());
	}

}
