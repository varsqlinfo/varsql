package com.varsql.web.app.setup.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.cache.CacheAutoConfiguration;
import org.springframework.boot.autoconfigure.data.jpa.JpaRepositoriesAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;
import org.springframework.boot.autoconfigure.jdbc.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration;
import org.springframework.boot.autoconfigure.transaction.TransactionAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.autoconfigure.OverrideAutoConfiguration;
import org.springframework.boot.test.autoconfigure.jdbc.TestDatabaseAutoConfiguration;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManagerAutoConfiguration;
import org.springframework.core.env.PropertySource;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import com.varsql.test.OnlyControllerTestCase;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.vartech.common.utils.VartechUtils;

//@ExtendWith(MockitoExtension.class)
//@WebMvcTest(value = AppSetupController.class ,properties = "classpath:application-test.properties")

class AppSetupControllerTest extends OnlyControllerTestCase{

	@Autowired
	private MockMvc mockMvc;

	@Test
	void installTest() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().id("a222").name("admin name").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().dbType("h2").build());
		
		mockMvc.perform(postCsrfAuth("/setup/install").contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
				.andExpect(status().is2xxSuccessful());
	}
	
	//@Test
	void installTest2() throws Exception {
		
		SetupConfigDTO dto = new SetupConfigDTO();
		
		dto.setUserInfo(AdminVO.builder().id("a222").name("admin name").name("varsql admin").email("admin@varsql.com").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("utf-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().dbType("h2").build());
		
		mockMvc.perform(getCsrfAuth("/asdf").contentType(MediaType.APPLICATION_JSON)
				.content(VartechUtils.objectToJsonString(dto))).andDo(print())
		.andExpect(status().is2xxSuccessful());
	}

}
