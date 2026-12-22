package com.varsql.web.app.setup.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.dataformat.xml.XmlMapper;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SampleDBSqlVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.io.RESOURCE_TYPE;

public class AppSetupServiceTest {

	/** 관리자 비밀번호 확인이 다르면(AdminVO @FieldMatch) 설치 파일을 만들기 전에 거부한다 */
	@Test
	void installRejectsPasswordMismatch() {
		SetupConfigDTO dto = new SetupConfigDTO();
		dto.setUserInfo(AdminVO.builder().id("admin").name("varsql admin").email("admin@varsql.test").pw("a1234").confirmPw("a12345").build());
		dto.setAppInfo(AppVO.builder().charset("UTF-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().type("h2").build());

		ResponseResult<?> result = new AppSetupService().install(dto);

		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
	}

	/** 설치 전 진행 상태는 READY 이고, 검사에서 거부된 요청은 진행 상태를 바꾸지 않는다 */
	@Test
	void progressIsReadyBeforeInstall() {
		AppSetupService service = new AppSetupService();
		assertEquals("READY", service.progress().get("state"));

		SetupConfigDTO dto = new SetupConfigDTO();
		dto.setUserInfo(AdminVO.builder().id("admin").name("varsql admin").email("admin@varsql.test").pw("a1234").confirmPw("a12345").build());
		dto.setAppInfo(AppVO.builder().charset("UTF-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(DatabaseVO.builder().type("h2").build());
		service.install(dto);

		assertEquals("READY", service.progress().get("state"));
		assertEquals(0, service.progress().get("step"));
	}

	@Test
	void installTest() throws Exception {
		XmlMapper xmlMapper = new XmlMapper();
		 // XML 데이터를 Java 객체로 변환
		SampleDBSqlVO person = xmlMapper.readValue(ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath("db/test/testdb-info.xml")), SampleDBSqlVO.class);
		
		assertNotNull(person.getProviderFileInfo(),"ProviderFileInfo is null");
		assertNotNull(person.getProviderInfo(),"ProviderInfo is null");
		assertNotNull(person.getConnectionInfo(),"ConnectionInfo is null");

	}

}
