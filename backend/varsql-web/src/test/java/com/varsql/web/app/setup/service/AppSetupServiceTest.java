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


	/** 설치 화면에서 고른 언어가 관리자 계정의 언어가 된다. 모르는 값이면 영어 */
	@Test
	void adminLangFollowsSelectedLanguage() {
		assertEquals("ko", AppSetupService.adminLang("ko"));
		assertEquals("ja", AppSetupService.adminLang("ja-JP"));
		assertEquals("zh", AppSetupService.adminLang("ZH"));
		assertEquals("en", AppSetupService.adminLang(null));
		assertEquals("en", AppSetupService.adminLang("fr"));
	}

	/** 올린 드라이버 파일 이름: 폴더를 떼고 jar 만 받는다. 경로를 벗어나는 이름은 받지 않는다 */
	@Test
	void driverJarNameAcceptsOnlyPlainJarNames() {
		assertEquals("postgresql-42.7.4.jar", AppSetupService.driverJarName("postgresql-42.7.4.jar"));
		assertEquals("ojdbc11.jar", AppSetupService.driverJarName("C:\\fakepath\\ojdbc11.jar"));
		assertEquals("driver.jar", AppSetupService.driverJarName("../../driver.jar"));
		assertEquals(null, AppSetupService.driverJarName("driver.zip"));
		assertEquals(null, AppSetupService.driverJarName("..jar"));
		assertEquals(null, AppSetupService.driverJarName("my driver.jar"));
		assertEquals(null, AppSetupService.driverJarName(null));
	}

	/** 설치가 끝난 서버(테스트 설치 경로)에는 드라이버를 올릴 수 없다 */
	@Test
	void uploadDriverIsRejectedAfterInstall() {
		if (!com.varsql.core.configuration.Configuration.getInstance().existsAppConfigFile()) {
			return;
		}
		ResponseResult<?> result = new AppSetupService().uploadDriver("postgresql", List.of());
		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
		assertTrue(result.getHeader().getResultMessage().contains("already installed"));
	}

	/** 내장 db(h2) 비밀번호 : 필수, 4~100자, 공백 없음, 확인 값과 같아야 한다 */
	@Test
	void embeddedDbPasswordRules() {
		assertEquals(null, AppSetupService.embeddedDbPasswordError("t3stpw", "t3stpw"));
		assertEquals(null, AppSetupService.embeddedDbPasswordError("t3stpw", null));
		assertTrue(AppSetupService.embeddedDbPasswordError(null, null).contains("required"));
		assertTrue(AppSetupService.embeddedDbPasswordError("", "").contains("required"));
		assertTrue(AppSetupService.embeddedDbPasswordError("abc", "abc").contains("length"));
		assertTrue(AppSetupService.embeddedDbPasswordError("a".repeat(101), null).contains("length"));
		assertTrue(AppSetupService.embeddedDbPasswordError("ab cd", "ab cd").contains("whitespace"));
		assertTrue(AppSetupService.embeddedDbPasswordError("t3stpw", "t3stpx").contains("different"));
	}

	/** h2 를 골랐는데 비밀번호가 없으면 설정 파일을 만들기 전에 거부한다 */
	@Test
	void installRejectsEmbeddedDbWithoutPassword() {
		AppSetupService service = new AppSetupService();
		ResponseResult<?> result = service.install(validDto(DatabaseVO.builder().type("h2").build()));

		assertEquals(ResultStatusCode.DATA_NOT_VALID, result.getHeader().getResultCode());
		assertTrue(result.getHeader().getResultMessage().contains("database password is required"));
		assertEquals("READY", service.progress().get("state"));
	}

	/** db.xml 에는 비밀번호를 암호화한 값(ENC(...))으로 넣고, 같은 키로 풀면 원래 값이다. 원본은 바꾸지 않는다 */
	@Test
	void dbConfigFilePasswordIsEncrypted() {
		java.util.Properties props = new java.util.Properties();
		props.setProperty("varsql.db.pw.secret.key", "test-secret-key-0123456789-abcdefghij");
		DatabaseVO dbInfo = DatabaseVO.builder().type("postgresql").driverClass("org.postgresql.Driver").url("jdbc:postgresql://db/varsql").username("varsql").pw("t3stpw").build();

		DatabaseVO fileInfo = AppSetupService.dbInfoForConfigFile(dbInfo, props);

		assertTrue(com.varsql.core.crypto.DbConfigPassword.isEncrypted(fileInfo.getPw()));
		assertEquals("t3stpw", com.varsql.core.crypto.DbConfigPassword.decrypt(props, fileInfo.getPw()));
		assertEquals("t3stpw", dbInfo.getPw());
		assertEquals("jdbc:postgresql://db/varsql", fileInfo.getUrl());
		assertEquals("varsql", fileInfo.getUsername());
		// 빈 비밀번호는 빈 값 그대로
		assertEquals("", AppSetupService.dbInfoForConfigFile(DatabaseVO.builder().type("postgresql").pw("").build(), props).getPw());
	}

	/** 로그인 추가 인증(OTP)은 설치 화면에서 "사용" 을 골랐을 때만 켠다. 보내지 않으면 사용 안 함 */
	@Test
	void otpIsOffUnlessSelected() {
		assertEquals("false", AppSetupService.otpEnabledValue(null));
		assertEquals("false", AppSetupService.otpEnabledValue(AppVO.builder().charset("UTF-8").build()));
		assertEquals("false", AppSetupService.otpEnabledValue(AppVO.builder().useOtp("N").build()));
		assertEquals("false", AppSetupService.otpEnabledValue(AppVO.builder().useOtp("true").build()));
		assertEquals("true", AppSetupService.otpEnabledValue(AppVO.builder().useOtp("Y").build()));
		assertEquals("varsql.login.otp.enabled", AppSetupService.OTP_ENABLED_KEY);
	}

	/**
	 * 설치 경로에 만드는 config/application.properties 는 안내용이다 : 값이 모두 주석이라 만든 직후에는 war 안의 기본 값이 그대로 쓰인다.
	 * 주석을 푼 줄이 섞이면 버전이 올라가 기본 값이 바뀌어도 옛 값이 계속 쓰인다.
	 */
	@Test
	void springConfigGuideFileChangesNothing() throws Exception {
		String text = ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath(AppSetupService.SPRING_CONFIG_TEMPLATE));
		java.util.Properties props = new java.util.Properties();
		props.load(new java.io.StringReader(text));
		assertEquals(0, props.size(), "uncommented : " + props.keySet());
		assertTrue(text.contains("#server.port="));
		// 한글 등이 들어가면 properties 파일로 읽을 때 깨진다
		assertTrue(text.chars().allMatch(ch -> ch < 128));
		assertEquals("config/application.properties", AppSetupService.SPRING_CONFIG_FILE);
		// classpath 의 config/ 아래에 두면 Spring 이 설치하지 않아도 읽는다
		assertTrue(!AppSetupService.SPRING_CONFIG_TEMPLATE.startsWith("config/"));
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

		// Tibero 는 설치 목록에서 뺐다
		assertEquals(7, types.size());
		assertEquals(null, SetupDatabaseType.of("tibero"));
		assertEquals("h2", types.get(0).get("type"));
		assertEquals(Boolean.TRUE, types.get(0).get("driverAvailable"));
		assertEquals("\"UID\"", SetupDatabaseType.ORACLE.quote("uid"));
		assertEquals("`UID`", SetupDatabaseType.MYSQL.quote("uid"));
	}
}
