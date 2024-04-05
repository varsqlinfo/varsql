package com.varsql.web.app.setup.controller;


import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.varsql.test.BaseControllerTestCase;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.vartech.common.utils.VartechUtils;


@WebMvcTest(AppSetupController.class)
class AppSetupControllerTest extends BaseControllerTestCase{

	@Autowired
	private MockMvc mockMvc;

	@Test
	@DisplayName("Request 이름이 null이면 BadRequest를 응답한다")
	void installTest() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().name("admin").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().build());
		
		mockMvc.perform(post("/setup/install").contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
				.andExpect(status().isBadRequest());
	}

}
