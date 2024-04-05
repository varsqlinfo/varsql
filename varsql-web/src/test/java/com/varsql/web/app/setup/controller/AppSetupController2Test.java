package com.varsql.web.app.setup.controller;


import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.junit.jupiter.SpringExtension;
import org.springframework.test.web.servlet.MockMvc;

import com.varsql.test.BaseControllerTestCase;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.vartech.common.utils.VartechUtils;

@SpringBootTest
@ExtendWith(SpringExtension.class)
@AutoConfigureMockMvc
class AppSetupController2Test extends BaseControllerTestCase{

	@Autowired
	private MockMvc mockMvc;

	@Test
	void installTest() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().name("admin").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().build());
		
		mockMvc.perform(post("/asdf").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
				.andExpect(status().isBadRequest());
	}

}
