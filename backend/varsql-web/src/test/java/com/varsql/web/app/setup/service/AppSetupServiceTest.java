package com.varsql.web.app.setup.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.dataformat.xml.XmlMapper;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.web.app.setup.support.SetupDatabaseType;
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


	private static SetupConfigDTO validDto(DatabaseVO dbInfo) {
		SetupConfigDTO dto = new SetupConfigDTO();
		dto.setUserInfo(AdminVO.builder().id("admin").name("varsql admin").email("admin@varsql.test").pw("a1234").confirmPw("a1234").build());
		dto.setAppInfo(AppVO.builder().charset("UTF-8").fileRetentionPeriod(30).build());
		dto.setDbInfo(dbInfo);
		return dto;
	}

	/** 내부 db 로 고를 수 없는 종류는 설정 파일을 만들기 전에 거부한다 */
	@Test
	void installRejectsUnsupportedDatabaseType() {
		AppSetupService service = new AppSetupService();
		ResponseResult<?> result = service.install(validDto(DatabaseVO.builder().type("db2").url("jdbc:db2://localhost/varsql").username("varsql").build()));

		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
		assertEquals("READY", service.progress().get("state"));
	}

	/** 고른 종류와 주소가 맞지 않으면(다른 드라이버로 가는 주소) 거부한다 */
	@Test
	void installRejectsUrlOfAnotherDatabase() {
		AppSetupService service = new AppSetupService();
		ResponseResult<?> result = service.install(validDto(DatabaseVO.builder().type("postgresql").url("jdbc:h2:mem:other").username("varsql").build()));

		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
		assertEquals("READY", service.progress().get("state"));
	}

	/** 드라이버가 클래스 경로에 없으면 안내와 함께 거부한다(테스트 클래스 경로에는 h2 만 있다) */
	@Test
	void installRejectsWhenDriverIsMissing() {
		AppSetupService service = new AppSetupService();
		ResponseResult<?> result = service.install(validDto(DatabaseVO.builder().type("cubrid").url("jdbc:cubrid:localhost:33000:varsql:::").username("varsql").build()));

		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
		assertTrue(result.getHeader().getResultMessage().contains("cubrid.jdbc.driver.CUBRIDDriver"));
		assertEquals("READY", service.progress().get("state"));
	}

	/** 설치 화면에 내려주는 내부 db 종류: h2 가 첫 번째(기본)이고 드라이버가 있다 */
	@Test
	void setupDatabaseTypes() {
		List<Map<String, Object>> types = SetupDatabaseType.toList();

		assertEquals(8, types.size());
		assertEquals("h2", types.get(0).get("type"));
		assertEquals(Boolean.TRUE, types.get(0).get("driverAvailable"));
		assertEquals("\"UID\"", SetupDatabaseType.ORACLE.quote("uid"));
		assertEquals("`UID`", SetupDatabaseType.MYSQL.quote("uid"));
	}
}
