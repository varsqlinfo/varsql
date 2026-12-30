package com.varsql.web.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.io.File;
import java.sql.Connection;

import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.test.BaseTestCase;
import com.varsql.test.TestDataFactory;
import com.varsql.web.VarsqlApplication;
import com.varsql.web.app.ai.provider.AiHttpTransport;
import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.repository.ai.AiChatMessageRepository;
import com.varsql.web.repository.ai.AiModelRepository;
import com.varsql.web.repository.ai.AiProviderRepository;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.DBTypeDriverProviderEntity;
import com.varsql.web.model.entity.sql.SqlFileEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.db.DBTypeDriverProviderRepository;
import com.varsql.web.repository.sql.SqlFileEntityRepository;
import com.varsql.web.repository.user.UserInfoRepository;

/**
 * SQL 작업 공간 REST API 통합 테스트.
 *
 * <p>실제 로그인(/login_check, JSON 응답) → 접속 DB 목록 → DB 진입 → 객체 목록 → SQL 실행 / 포맷 → SQL 파일 → 로그아웃까지
 * security filter, interceptor(conuid 권한 검사), 서비스, core SQL 엔진을 모두 거쳐 확인한다.
 *
 * <p>메타 DB 는 Gradle 이 만드는 build/test-varsql-home 을 쓰고, 테스트 데이터는 트랜잭션 롤백으로 지운다.
 * SQL 실행 대상 DB 는 별도 H2 메모리 DB 다(메타 DB 와 분리).
 */
@SpringBootTest(classes = VarsqlApplication.class)
@AutoConfigureMockMvc
@Transactional
class SqlWorkspaceApiTest extends BaseTestCase {

	/*
	 * 대상 DB 는 파일 DB 로 둔다. varsql 은 등록된 드라이버 jar 를 별도 클래스로더로 읽으므로
	 * 테스트 classpath 의 H2 와 메모리 DB 를 공유할 수 없다. 준비용 연결을 닫은 뒤(파일 잠금 해제) varsql 이 연다.
	 */
	private static final String TARGET_DB_URL = "jdbc:h2:file:" + new File("build/tmp/api-test-target/target").getAbsolutePath().replace('\\', '/');

	private static final String LOGIN_ID = "apitest";
	private static final String LOGIN_PW = "Api-test-1234";
	private static final String DB_NAME = "api-target-db";

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private MockMvc mockMvc;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	private UserInfoRepository userInfoRepository;

	@Autowired
	private DBConnectionEntityRepository dbConnectionEntityRepository;

	@Autowired
	private DBTypeDriverProviderRepository dbTypeDriverProviderRepository;

	@Autowired
	private SqlFileEntityRepository sqlFileEntityRepository;

	@Autowired
	private AiProviderRepository aiProviderRepository;

	@Autowired
	private AiModelRepository aiModelRepository;

	@Autowired
	private AiChatMessageRepository aiChatMessageRepository;

	@Autowired
	private com.varsql.web.app.ai.provider.AiModelRouter aiModelRouter;

	private String vconnid;

	private DBTypeDriverProviderEntity provider;

	/** SQL 실행 대상 DB(테스트용 H2 파일 DB) 테이블 / 데이터 준비 */
	@BeforeAll
	static void createTargetDatabase() throws Exception {
		// varsql 이 접속할 때와 같은 드라이버 jar 로 만든다(H2 파일 형식은 버전마다 다르다)
		java.util.Properties props = new java.util.Properties();
		props.put("user", "sa");
		props.put("password", "");
		try (java.net.URLClassLoader loader = new java.net.URLClassLoader(new java.net.URL[] { new File(h2DriverJarPath()).toURI().toURL() }, ClassLoader.getPlatformClassLoader());
				Connection conn = ((java.sql.Driver) Class.forName("org.h2.Driver", true, loader).getDeclaredConstructor().newInstance()).connect(TARGET_DB_URL, props);
				Statement stmt = conn.createStatement()) {
			stmt.execute("drop table if exists API_TEST_CHILD");
			stmt.execute("drop table if exists API_TEST");
			stmt.execute("create table API_TEST (ID int primary key, NAME varchar(100))");
			stmt.execute("insert into API_TEST values (1, 'one'), (2, 'two'), (3, 'rowdata-three')");
			// ERD 관계(FK) 조회용
			stmt.execute("create table API_TEST_CHILD (CHILD_ID int primary key, API_TEST_ID int not null, constraint FK_API_TEST_CHILD foreign key (API_TEST_ID) references API_TEST(ID))");
		}
	}

	@BeforeEach
	void setUpMetaData() {
		// 관리자 계정(비밀번호는 PasswordEncodeConverter 가 저장 시 암호화)
		UserEntity user = UserEntity.builder()
				.uid(LOGIN_ID)
				.upw(LOGIN_PW)
				.uname("api tester")
				.uemail("apitest@varsql.test")
				.userRole("ADMIN")
				.acceptYn(true)
				.blockYn(false)
				.build();
		setRegUpdId(user);
		userInfoRepository.save(user);

		// SQL 실행 대상 DB 드라이버. 제품과 같이 드라이버 jar 경로(pathType=path)로 등록한다(설치 화면의 테스트 DB 와 같은 jar)
		provider = DBTypeDriverProviderEntity.builder()
				.driverId("004")
				.providerName("api-test-h2")
				.dbType("H2")
				.directYn("N")
				.driverClass("org.h2.Driver")
				.pathType("path")
				.driverPath(h2DriverJarPath())
				.validationQuery("select 1")
				.build();
		setRegUpdId(provider);
		provider = dbTypeDriverProviderRepository.save(provider);

		// SQL 실행 대상 DB 접속 정보
		DBConnectionEntity conn = TestDataFactory.connectionBuilder(provider)
				.vname(DB_NAME)
				.vurl(TARGET_DB_URL)
				.vid("sa")
				.vpw("")
				.build();
		setRegUpdId(conn);
		vconnid = dbConnectionEntityRepository.save(conn).getVconnid();

		// 비밀번호 암호화(converter)는 DB 에 쓸 때만 적용된다. 같은 영속성 컨텍스트에 원문 비밀번호 엔티티가 남아 있으면
		// 로그인 비교가 실패하므로 DB 에 반영하고 비운다(트랜잭션은 테스트 종료 시 롤백).
		entityManager.flush();
		entityManager.clear();
	}

	@Test
	void unauthenticatedApiReturnsJson() throws Exception {
		// entry point 는 /invalidLogin 으로 forward 하고 그 응답이 JSON(header.resultCode LOGIN_INVALID)이다.
		// MockMvc 는 forward 를 따라가지 않으므로 forward 대상과 그 응답을 각각 확인한다.
		MvcResult mvcResult = mockMvc.perform(get("/api/auth/me")).andReturn();
		assertEquals("/invalidLogin", mvcResult.getResponse().getForwardedUrl());

		JsonNode result = json(mockMvc.perform(get("/invalidLogin").header("X-Requested-With", "XMLHttpRequest")).andReturn());
		assertEquals(ResultStatusCode.LOGIN_INVALID.getCode(), result.at("/header/resultCode").asInt());
	}

	@Test
	void loginFailReturnsJson() throws Exception {
		MvcResult mvcResult = mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", LOGIN_ID)
				.param("vsql_login_password", "wrong-password")
				.with(csrf())).andReturn();

		assertEquals(401, mvcResult.getResponse().getStatus());
		JsonNode result = json(mvcResult);
		assertEquals(ResultStatusCode.LOGIN_INVALID.getCode(), result.at("/header/resultCode").asInt());
		assertEquals("msg.login.fail", result.at("/header/messageCode").asText());

		// 서버 문구는 요청 언어(로그인 전에는 Accept-Language)로 내려간다
		assertEquals("아이디 또는 비밀번호를 잘못 입력하셨습니다", loginFailMessage("ko-KR,ko;q=0.9"));
		assertEquals("Incorrect username or password", loginFailMessage("en-US"));
		assertEquals("ユーザー名またはパスワードが間違っています", loginFailMessage("ja"));
		assertEquals("用户名或密码输入错误", loginFailMessage("zh-CN"));
		// 지원하지 않는 언어는 영어(기존 LocaleConstants 기본값)
		assertEquals("Incorrect username or password", loginFailMessage("fr"));
	}

	private String loginFailMessage(String acceptLanguage) throws Exception {
		return json(mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.header("Accept-Language", acceptLanguage)
				.param("vsql_login_id", LOGIN_ID)
				.param("vsql_login_password", "wrong-password")
				.with(csrf())).andReturn()).at("/header/resultMessage").asText();
	}

	@Test
	void sqlWorkspaceFlow() throws Exception {
		MockHttpSession session = login();

		// 현재 사용자
		JsonNode me = json(mockMvc.perform(get("/api/auth/me").session(session)).andReturn());
		assertSuccess(me);
		assertEquals(LOGIN_ID, me.at("/body/item/uid").asText());
		assertEquals("ADMIN", me.at("/body/item/topAuthority").asText());

		// 접속 DB 목록
		String conuid = findConuid(session);
		String base = "/api/databases/" + conuid;

		// DB 진입(권한 검사 + 접속 이력)
		JsonNode workspace = json(mockMvc.perform(get(base + "/workspace").session(session)).andReturn());
		assertSuccess(workspace);
		assertEquals(DB_NAME, workspace.at("/body/item/vname").asText());
		assertTrue(workspace.at("/body/item/screenSetting").isObject(), "screenSetting 은 JSON 객체로 내려준다");

		// 서비스 메뉴
		JsonNode serviceMenu = json(mockMvc.perform(get(base + "/service-menu").session(session)).andReturn());
		assertSuccess(serviceMenu);
		assertTrue(serviceMenu.at("/body/list").size() > 0, "service menu");

		// 테이블 목록
		JsonNode tables = json(mockMvc.perform(get(base + "/objects").param("objectType", "table").session(session)).andReturn());
		assertSuccess(tables);
		assertTrue(containsName(tables.at("/body/list"), "API_TEST"), "table list : " + tables);

		// ERD 보기: 스키마 목록과 FK 관계
		JsonNode erdInfo = json(mockMvc.perform(get(base + "/utils/erd").session(session)).andReturn());
		assertSuccess(erdInfo);
		assertFalse(erdInfo.at("/body/item/currentSchemaName").asText().isEmpty(), "erd info : " + erdInfo);
		JsonNode relations = json(mockMvc.perform(get(base + "/utils/erd/relations").session(session)).andReturn());
		assertSuccess(relations);
		assertEquals(1, relations.at("/body/list").size(), "erd relations : " + relations);
		assertEquals("FK_API_TEST_CHILD", relations.at("/body/list/0/fkName").asText());
		assertEquals("API_TEST_CHILD", relations.at("/body/list/0/fkTable").asText());
		assertEquals("API_TEST_ID", relations.at("/body/list/0/fkColumn").asText());
		assertEquals("API_TEST", relations.at("/body/list/0/pkTable").asText());
		assertEquals("ID", relations.at("/body/list/0/pkColumn").asText());
		assertEquals(1, relations.at("/body/list/0/keySeq").asInt());
		// 다른 스키마에는 관계가 없다
		JsonNode otherRelations = json(mockMvc.perform(get(base + "/utils/erd/relations").param("schema", "INFORMATION_SCHEMA").session(session)).andReturn());
		assertSuccess(otherRelations);
		assertEquals(0, otherRelations.at("/body/list").size(), "다른 스키마 관계 : " + otherRelations);

		// 객체 패널의 스키마 선택: 경로의 {conuid} 가 schema 파라미터를 기본 스키마로 덮어쓰지 않는다
		JsonNode otherSchema = json(mockMvc.perform(get(base + "/objects").param("objectType", "table").param("schema", "INFORMATION_SCHEMA").session(session)).andReturn());
		assertSuccess(otherSchema);
		assertFalse(containsName(otherSchema.at("/body/list"), "API_TEST"), "다른 스키마 목록 : " + otherSchema);
		JsonNode otherColumns = json(mockMvc.perform(get(base + "/objects/metadata").param("objectType", "table").param("objectName", "API_TEST").param("schema", "INFORMATION_SCHEMA").session(session)).andReturn());
		assertSuccess(otherColumns);
		assertTrue(otherColumns.at("/body/list/0/colList").isMissingNode() || otherColumns.at("/body/list/0/colList").size() == 0, "다른 스키마에는 API_TEST 컬럼이 없다 : " + otherColumns);
		JsonNode baseColumns = json(mockMvc.perform(get(base + "/objects/metadata").param("objectType", "table").param("objectName", "API_TEST").param("schema", "").session(session)).andReturn());
		assertTrue(baseColumns.at("/body/list/0/colList").size() > 0, "빈 스키마는 기본 스키마 : " + baseColumns);

		// 실행계획: 지원 여부는 workspace 정보로, 계획은 /sql/explain
		assertTrue(workspace.at("/body/item/executionPlan/supported").asBoolean(), "H2 는 실행계획 지원 : " + workspace);
		assertTrue(workspace.at("/body/item/executionPlan/analyze").asBoolean());
		JsonNode plan = json(mockMvc.perform(post(base + "/sql/explain").session(session).with(csrf()).param("sql", "select * from API_TEST where NAME = 'one';\nselect * from API_TEST where ID = 1")).andReturn());
		assertSuccess(plan);
		assertEquals(2, plan.at("/body/list").size(), "문장마다 계획 하나 : " + plan);
		assertEquals("H2", plan.at("/body/list/0/dbType").asText());
		assertTrue(plan.at("/body/list/0/nodes/0/fullScan").asBoolean(), "인덱스 없는 조건은 테이블 전체 읽기 : " + plan);
		assertFalse(plan.at("/body/list/1/nodes/0/fullScan").asBoolean());
		assertTrue(plan.at("/body/list/0/text").asText().contains("tableScan"));
		// 실제 실행 계획은 조회 문장만
		JsonNode analyzeUpdate = json(mockMvc.perform(post(base + "/sql/explain").session(session).with(csrf()).param("analyze", "true").param("sql", "update API_TEST set NAME = 'x' where ID = 1")).andReturn());
		assertTrue(analyzeUpdate.at("/header/resultCode").asInt() >= VarsqlAppCode.EC_SQL.getCode(), "변경 문장의 analyze 는 거부 : " + analyzeUpdate);
		JsonNode analyzeSelect = json(mockMvc.perform(post(base + "/sql/explain").session(session).with(csrf()).param("analyze", "true").param("sql", "select * from API_TEST")).andReturn());
		assertSuccess(analyzeSelect);
		assertTrue(analyzeSelect.at("/body/list/0/analyze").asBoolean());
		// 오류 SQL / 값이 없는 파라미터는 실행하지 않고 오류
		JsonNode planError = json(mockMvc.perform(post(base + "/sql/explain").session(session).with(csrf()).param("sql", "select * from NOT_EXISTS_TABLE")).andReturn());
		assertTrue(planError.at("/header/resultCode").asInt() >= VarsqlAppCode.EC_SQL.getCode(), "plan error : " + planError);
		JsonNode planTemplate = json(mockMvc.perform(post(base + "/sql/explain").session(session).with(csrf()).param("sql", "select * from API_TEST where NAME = #{a}")).andReturn());
		assertTrue(planTemplate.at("/header/resultCode").asInt() >= VarsqlAppCode.EC_SQL.getCode(), "missing parameter : " + planTemplate);

		// SQL 실행: 조회
		JsonNode select = json(execute(session, base, "select ID, NAME from API_TEST order by ID"));
		assertSuccess(select);
		assertEquals(1, select.at("/body/list").size());
		assertEquals(3, select.at("/body/list/0/resultCnt").asInt());
		assertEquals(3, select.at("/body/list/0/data").size());

		// SQL 실행: 파라미터(#{이름}, 화면의 파라미터 영역 값)
		MvcResult paramResult = mockMvc.perform(post(base + "/sql/execute").session(session).with(csrf())
				.param("sql", "select ID, NAME from API_TEST where ID = #{id}")
				.param("sqlParam", "{\"id\":\"2\"}")
				.param("limit", "100")
				.param("requid$$", UUID.randomUUID().toString())).andReturn();
		JsonNode param = json(paramResult);
		assertSuccess(param);
		assertEquals(1, param.at("/body/list/0/data").size(), "param : " + param);
		// 결과 data 의 키는 컬럼 key(A, B ...)다
		assertEquals("two", param.at("/body/list/0/data/0/B").asText(), "param : " + param);

		// SQL 실행: 파라미터 값이 없으면 실행하지 않고 EC_SQL_MISSING_PARAMETER(daracl-sql-parser)
		JsonNode missing = json(mockMvc.perform(post(base + "/sql/execute").session(session).with(csrf())
				.param("sql", "select ID from API_TEST where ID = #{id}")
				.param("sqlParam", "{}")
				.param("limit", "100")
				.param("requid$$", UUID.randomUUID().toString())).andReturn());
		assertEquals(VarsqlAppCode.EC_SQL_MISSING_PARAMETER.getCode(), missing.at("/header/resultCode").asInt(), "missing : " + missing);

		// SQL 실행: 동적 SQL({{if}}) — 조건 변수가 null 이면 조건절을 뺀다
		JsonNode dynamic = json(mockMvc.perform(post(base + "/sql/execute").session(session).with(csrf())
				.param("sql", "select ID from API_TEST where 1 = 1 {{if id != null}} and ID = #{id} {{/if}}")
				.param("sqlParam", "{\"id\":null}")
				.param("limit", "100")
				.param("requid$$", UUID.randomUUID().toString())).andReturn());
		assertSuccess(dynamic);
		assertEquals(3, dynamic.at("/body/list/0/data").size(), "dynamic : " + dynamic);

		// 사용자 템플릿(JEXL) 실행
		JsonNode rendered = json(mockMvc.perform(post(base + "/utils/template-render").session(session).with(csrf())
				.contentType(org.springframework.http.MediaType.APPLICATION_JSON)
				.content("{\"template\":\"\\n$$ for (var c : columns) {\\n${h:camelCase(c.name)}\\n$$ }\\n\",\"data\":{\"columns\":[{\"name\":\"USER_ID\"},{\"name\":\"USER_NM\"}]},\"trim\":true}")).andReturn());
		assertSuccess(rendered);
		assertEquals("userId\nuserNm", rendered.at("/body/item").asText());
		// 템플릿 오류 문구는 세션 언어(로그인 / 환경설정에서 정한 언어)를 따른다
		Object loginLocale = session.getAttribute(org.springframework.web.servlet.i18n.SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME);
		session.setAttribute(org.springframework.web.servlet.i18n.SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME, java.util.Locale.KOREAN);
		JsonNode badTemplate = json(mockMvc.perform(post(base + "/utils/template-render").session(session).with(csrf())
				.contentType(org.springframework.http.MediaType.APPLICATION_JSON)
				.content("{\"template\":\"${h:camelCase(}\",\"data\":{}}")).andReturn());
		assertEquals(VarsqlAppCode.EC_TEMPLATE_CONFIGURATION.getCode(), badTemplate.at("/header/resultCode").asInt(), "template : " + badTemplate);
		assertTrue(badTemplate.at("/header/resultMessage").asText().startsWith("문법 오류"), "template : " + badTemplate);
		assertEquals("template.error.syntax.at", badTemplate.at("/header/messageCode").asText(), "template : " + badTemplate);
		// 세션 언어(환경설정에서 바꾼 언어)를 따른다
		session.setAttribute(org.springframework.web.servlet.i18n.SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME, java.util.Locale.ENGLISH);
		JsonNode badTemplateEn = json(mockMvc.perform(post(base + "/utils/template-render").session(session).with(csrf())
				.contentType(org.springframework.http.MediaType.APPLICATION_JSON)
				.content("{\"template\":\"${h:camelCase(}\",\"data\":{}}")).andReturn());
		assertTrue(badTemplateEn.at("/header/resultMessage").asText().startsWith("Syntax error (line 1, column"), "template : " + badTemplateEn);
		JsonNode longTemplate = json(mockMvc.perform(post(base + "/utils/template-render").session(session).with(csrf())
				.contentType(org.springframework.http.MediaType.APPLICATION_JSON)
				.content("{\"template\":\"" + "a".repeat(com.varsql.core.common.template.UserTemplateFactory.MAX_TEMPLATE_LENGTH + 1) + "\",\"data\":{}}")).andReturn());
		assertEquals("The template is too long (max " + com.varsql.core.common.template.UserTemplateFactory.MAX_TEMPLATE_LENGTH + " characters).", longTemplate.at("/header/resultMessage").asText());
		session.setAttribute(org.springframework.web.servlet.i18n.SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME, loginLocale);

		// 기본 사용자 템플릿(설정 값이 없을 때)은 JEXL 이다
		JsonNode menuPref = json(mockMvc.perform(get(base + "/preferences/main.contextmenu.serviceobject").session(session)).andReturn());
		assertSuccess(menuPref);
		assertTrue(menuPref.toString().contains("h:bind"), "pref : " + menuPref);
		assertFalse(menuPref.toString().contains("{{"), "pref : " + menuPref);

		// SQL 실행: 여러 문장(변경 + 조회). 결과는 문장별로 내려온다
		JsonNode multi = json(execute(session, base, "update API_TEST set NAME = 'uno' where ID = 1;\nselect NAME from API_TEST where ID = 1;"));
		assertSuccess(multi);
		assertEquals(2, multi.at("/body/list").size());

		// SQL 실행: 오류. header 에 오류 코드 / 메시지, body.metadata 에 오류 줄
		JsonNode error = json(execute(session, base, "select * from NOT_EXISTS_TABLE"));
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), error.at("/header/resultCode").asInt(), "sql error : " + error);
		assertTrue(error.at("/header/resultCode").asInt() >= VarsqlAppCode.EC_SQL.getCode(), "sql error code : " + error);
		assertFalse(error.at("/header/resultMessage").asText().isEmpty());
		assertNotNull(error.at("/body/metadata/errorLine"));

		// SQL 포맷
		JsonNode format = json(mockMvc.perform(post(base + "/sql/format").session(session).with(csrf())
				.param("sql", "select ID,NAME from API_TEST where ID=1")).andReturn());
		assertSuccess(format);
		assertTrue(format.at("/body/item").asText().toLowerCase().contains("from"), "format : " + format);

		// SQL 포맷 설정(설정 > SQL 포맷 설정)을 함께 보내면 결과에 반영된다
		JsonNode formatUpper = json(mockMvc.perform(post(base + "/sql/format").session(session).with(csrf())
				.param("sql", "select ID,NAME from API_TEST where ID=1")
				.param("keywordCase", "UPPER")
				.param("commaPosition", "LEADING")).andReturn());
		assertSuccess(formatUpper);
		String upperSql = formatUpper.at("/body/item").asText();
		assertTrue(upperSql.contains("SELECT") && upperSql.contains("FROM"), "format option : " + formatUpper);
		assertTrue(upperSql.lines().anyMatch(line -> line.trim().startsWith(",")), "format comma : " + formatUpper);

		// 테이블 생성 SQL 만들기: 화면에서 고른 PK 가 제약 조건으로 나온다
		JsonNode genTable = json(mockMvc.perform(post(base + "/utils/gen/create-table-ddl").session(session).with(csrf())
				.param("schema", "")
				.param("convertDb", "H2")
				.param("templateParam", "{\"dbType\":\"H2\",\"objectName\":\"T_NEW\",\"keyList\":[{\"columnName\":\"ID\",\"constraintName\":\"pk_T_NEW\",\"type\":\"PK\"}],"
						+ "\"columnList\":[{\"name\":\"ID\",\"typeName\":\"INTEGER\",\"nullable\":\"N\"},{\"name\":\"NM\",\"typeName\":\"VARCHAR\",\"length\":20,\"nullable\":\"Y\"}],"
						+ "\"commentsList\":[],\"ddlOpt\":{\"addDropClause\":true}}")).andReturn());
		assertSuccess(genTable);
		String genScript = genTable.at("/body/list/0/createScript").asText();
		assertTrue(genScript.contains("CREATE TABLE T_NEW(") && genScript.contains("NM VARCHAR(20)"), "gen table : " + genTable);
		assertTrue(genScript.contains("ALTER TABLE T_NEW ADD CONSTRAINT pk_T_NEW PRIMARY KEY (ID);"), "gen table pk : " + genScript);

		// 타입 자동 완성 목록: DB 고유 타입이 먼저, 공통 타입이 뒤에 온다
		JsonNode oracleTypes = json(mockMvc.perform(get(base + "/utils/gen/data-types").session(session).param("dbType", "ORACLE")).andReturn());
		assertSuccess(oracleTypes);
		List<String> oracleTypeNames = new ArrayList<>();
		oracleTypes.at("/body/list").forEach((node) -> oracleTypeNames.add(node.asText()));
		assertTrue(oracleTypeNames.contains("VARCHAR2") && oracleTypeNames.contains("NUMBER"), "oracle types : " + oracleTypeNames);
		assertTrue(oracleTypeNames.indexOf("VARCHAR2") < oracleTypeNames.indexOf("INTEGER"), "vender types first : " + oracleTypeNames);
		assertFalse(oracleTypeNames.contains("OTHER"), "no OTHER : " + oracleTypeNames);
		assertEquals(oracleTypeNames.size(), new java.util.HashSet<>(oracleTypeNames).size(), "no duplicate : " + oracleTypeNames);
		JsonNode h2Types = json(mockMvc.perform(get(base + "/utils/gen/data-types").session(session).param("dbType", "h2")).andReturn());
		assertSuccess(h2Types);
		assertTrue(h2Types.at("/body/list").toString().contains("CHARACTER VARYING") && !h2Types.at("/body/list").toString().contains("VARCHAR2"), "h2 types : " + h2Types);

		// SQL 파일: 저장 → 목록 → 상세 → 삭제
		JsonNode saved = json(mockMvc.perform(post(base + "/sql-files").session(session).with(csrf())
				.param("mode", "newfile")
				.param("sqlTitle", "api test sql")
				.param("sqlCont", "select 1")).andReturn());
		assertSuccess(saved);
		String sqlId = saved.at("/body/item/sqlId").asText();
		assertFalse(sqlId.isEmpty(), "saved sql : " + saved);

		JsonNode sqlList = json(mockMvc.perform(get(base + "/sql-files").session(session)).andReturn());
		assertSuccess(sqlList);
		assertTrue(sqlList.toString().contains(sqlId), "sql list : " + sqlList);

		JsonNode detail = json(mockMvc.perform(get(base + "/sql-files/" + sqlId).session(session)).andReturn());
		assertSuccess(detail);
		assertEquals("select 1", detail.at("/body/item/sqlCont").asText(), "sql detail : " + detail);

		JsonNode deleted = json(mockMvc.perform(delete(base + "/sql-files/" + sqlId).session(session).with(csrf())).andReturn());
		assertSuccess(deleted);

		// DB 탭 상태 저장(PUT)
		JsonNode tab = json(mockMvc.perform(put(base + "/tab").session(session).with(csrf()).param("mode", "add")).andReturn());
		assertSuccess(tab);

		// 로그아웃(JSON)
		JsonNode logout = json(mockMvc.perform(get("/logout").session(session).header("X-Requested-With", "XMLHttpRequest")).andReturn());
		assertSuccess(logout);
	}

	@Test
	void sqlFileTabsKeepOrderAndOwnerOnly() throws Exception {
		MockHttpSession session = login();
		String base = "/api/databases/" + findConuid(session);

		// 다른 사용자의 SQL 파일
		SqlFileEntity other = SqlFileEntity.builder().vconnid(vconnid).viewid("OTHER-VIEWID").sqlTitle("other file").sqlCont("other secret").build();
		setRegUpdId(other);
		String otherId = sqlFileEntityRepository.saveAndFlush(other).getSqlId();

		// 새 파일 3개를 만들고 차례로 탭에 연다(화면과 같은 순서: newfile → addTab)
		String a = newFileTab(session, base, "A", null);
		String b = newFileTab(session, base, "B", a);
		String c = newFileTab(session, base, "C", b);
		assertEquals(java.util.List.of(a, b, c), tabIds(session, base));

		// C 를 맨 앞으로 → C A B, 다시 A 뒤로 → A C B
		assertSuccess(saveSql(session, base, "moveTab", "sqlId", c, "prevSqlId", "", "firstSqlId", a));
		assertEquals(java.util.List.of(c, a, b), tabIds(session, base));
		assertSuccess(saveSql(session, base, "moveTab", "sqlId", c, "prevSqlId", a));
		assertEquals(java.util.List.of(a, c, b), tabIds(session, base));

		// 탭 하나 닫기 / 다른 탭 닫기
		assertSuccess(saveSql(session, base, "delTab", "sqlId", c, "len", "2"));
		assertEquals(java.util.List.of(a, b), tabIds(session, base));
		assertSuccess(saveSql(session, base, "delTab-other", "sqlId", b, "len", "1"));
		assertEquals(java.util.List.of(b), tabIds(session, base));

		// 새 파일에 다른 사용자 파일 id 를 넣어도 덮어쓰지 않는다
		JsonNode created = saveSql(session, base, "newfile", "sqlId", otherId, "sqlTitle", "mine", "sqlCont", "mine");
		assertSuccess(created);
		assertNotEquals(otherId, created.at("/body/item/sqlId").asText(), "newfile : " + created);
		entityManager.flush();
		entityManager.clear();
		assertEquals("other secret", sqlFileEntityRepository.findById(otherId).orElseThrow().getSqlCont());
		assertEquals("OTHER-VIEWID", sqlFileEntityRepository.findById(otherId).orElseThrow().getViewid());

		// 다른 사용자 파일은 탭으로 열 수 없고, 상세 / 목록에도 나오지 않는다
		JsonNode addOther = saveSql(session, base, "addTab", "sqlId", otherId, "prevSqlId", b);
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), addOther.at("/header/resultCode").asInt(), "addTab other : " + addOther);
		assertFalse(tabsJson(session, base).toString().contains("other secret"));
		JsonNode otherDetail = json(mockMvc.perform(get(base + "/sql-files/" + otherId).session(session)).andReturn());
		assertFalse(otherDetail.toString().contains("other secret"), "detail : " + otherDetail);
		assertFalse(json(mockMvc.perform(get(base + "/sql-files").session(session)).andReturn()).toString().contains(otherId));

		// 다른 사용자 파일은 지워지지 않는다
		mockMvc.perform(delete(base + "/sql-files/" + otherId).session(session).with(csrf()).param("len", "1")).andReturn();
		entityManager.flush();
		entityManager.clear();
		assertTrue(sqlFileEntityRepository.findById(otherId).isPresent(), "other file deleted");

		// 본인 파일 삭제는 탭도 지운다
		assertSuccess(json(mockMvc.perform(delete(base + "/sql-files/" + b).session(session).with(csrf()).param("len", "0")).andReturn()));
		assertEquals(java.util.List.of(), tabIds(session, base));
	}

	private JsonNode saveSql(MockHttpSession session, String base, String mode, String... params) throws Exception {
		MockHttpServletRequestBuilder request = post(base + "/sql-files").session(session).with(csrf()).param("mode", mode);
		for (int i = 0; i + 1 < params.length; i += 2) {
			request.param(params[i], params[i + 1]);
		}
		return json(mockMvc.perform(request).andReturn());
	}

	private String newFileTab(MockHttpSession session, String base, String title, String prevSqlId) throws Exception {
		JsonNode created = saveSql(session, base, "newfile", "sqlTitle", title, "sqlCont", "select '" + title + "'");
		assertSuccess(created);
		String sqlId = created.at("/body/item/sqlId").asText();
		assertSuccess(saveSql(session, base, "addTab", "sqlId", sqlId, "prevSqlId", prevSqlId == null ? "" : prevSqlId));
		return sqlId;
	}

	private JsonNode tabsJson(MockHttpSession session, String base) throws Exception {
		entityManager.flush();
		entityManager.clear();
		JsonNode tabs = json(mockMvc.perform(get(base + "/sql-files/tabs").session(session)).andReturn());
		assertSuccess(tabs);
		return tabs;
	}

	private java.util.List<String> tabIds(MockHttpSession session, String base) throws Exception {
		java.util.List<String> ids = new java.util.ArrayList<>();
		for (JsonNode item : tabsJson(session, base).at("/body/list")) {
			ids.add(item.path("sqlId").asText());
		}
		return ids;
	}

	/** AI SQL 채팅 : 모델 선택지 -> 생성 -> 선택 영역 수정 -> 오류 수정 -> 대화 이력 -> 초기화 */
	@Test
	void aiSqlChatFlow() throws Exception {
		MockHttpSession session = login();
		String base = "/api/databases/" + findConuid(session) + "/ai";
		String apiKey = "sk-test-secret-key";

		// 호출할 수 있는 모델이 없으면 꺼져 있다(설치 기본 데이터는 API Key 가 없다)
		JsonNode none = json(mockMvc.perform(get(base + "/models").session(session)).andReturn());
		assertSuccess(none);
		assertFalse(none.at("/body/item/enabled").asBoolean(), "models : " + none);
		JsonNode notConfigured = json(mockMvc.perform(post(base + "/sql/generate").session(session).with(csrf()).param("message", "목록")).andReturn());
		assertEquals("NOT_CONFIGURED", notConfigured.at("/body/item/failCode").asText(), "response : " + notConfigured);

		AiProviderEntity aiProvider = aiProviderRepository.save(AiProviderEntity.builder().providerCode("test-ai").providerName("Test AI")
				.apiBaseUrl("https://ai.example.test/v1").apiKey(com.varsql.core.crypto.PasswordCryptionFactory.getInstance().encrypt(apiKey)).enabledYn(true).sortOrder(0).build());
		AiModelEntity aiModel = aiModelRepository.save(AiModelEntity.builder().providerId(aiProvider.getProviderId()).modelCode("test-model").modelName("Test Model")
				.enabledYn(true).defaultYn(true).sqlEnabledYn(true).supportsStructuredOutputYn(true).sortOrder(0).modelOptions("{}").build());
		// SQL 용이 아닌 모델은 선택지에 없다
		aiModelRepository.save(AiModelEntity.builder().providerId(aiProvider.getProviderId()).modelCode("chat-only").modelName("Chat Only")
				.enabledYn(true).sqlEnabledYn(false).sortOrder(1).modelOptions("{}").build());

		JsonNode models = json(mockMvc.perform(get(base + "/models").session(session)).andReturn());
		assertTrue(models.at("/body/item/enabled").asBoolean(), "models : " + models);
		assertEquals(1, models.at("/body/item/items").size());
		assertEquals(aiModel.getModelId(), models.at("/body/item/items/0/value").asText());
		assertTrue(models.at("/body/item/items/0/default").asBoolean());
		assertFalse(models.toString().contains(apiKey), "api key leaked");

		// AI Provider 로 나가는 호출은 가짜로 바꾼다(외부로 보내지 않는다). 다른 테스트와 컨텍스트를 같이 쓰므로 끝나면 되돌린다
		AiHttpTransport originalTransport = aiModelRouter.getTransport();
		AiHttpTransport aiHttpTransport = org.mockito.Mockito.mock(AiHttpTransport.class);
		aiModelRouter.setTransport(aiHttpTransport);
		try {
		java.util.List<String[]> calls = new java.util.ArrayList<>();
		java.util.Deque<String> answers = new java.util.ArrayDeque<>();
		org.mockito.Mockito.when(aiHttpTransport.post(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyMap(),
				org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyInt())).thenAnswer((invocation) -> {
			java.util.Map<String, String> headers = invocation.getArgument(1);
			calls.add(new String[] { invocation.getArgument(0), headers.get("Authorization"), invocation.getArgument(2) });
			com.fasterxml.jackson.databind.node.ObjectNode response = objectMapper.createObjectNode();
			response.putArray("choices").addObject().putObject("message").put("content", answers.poll());
			response.putObject("usage").put("total_tokens", 10);
			return new AiHttpTransport.Response(200, response.toString());
		});

		// 생성 : 첫 답은 문법이 틀려 다시 만들게 한다
		answers.add("{\"status\":\"SUCCESS\",\"sql\":\"select * frm API_TEST where\",\"explanation\":\"x\"}");
		answers.add("```json\n{\"status\":\"SUCCESS\",\"sql\":\"select ID, NAME from API_TEST;\",\"explanation\":\"목록\",\"usedTables\":[\"API_TEST\"]}\n```");
		JsonNode generated = json(mockMvc.perform(post(base + "/sql/generate").session(session).with(csrf())
				.param("message", "API_TEST 목록").param("requestId", "req-00000001")).andReturn());
		assertSuccess(generated);
		assertEquals("SUCCESS", generated.at("/body/item/resultStatus").asText(), "response : " + generated);
		assertEquals("select ID, NAME from API_TEST", generated.at("/body/item/sql").asText());
		assertEquals("Test Model", generated.at("/body/item/modelName").asText());
		assertEquals(20, generated.at("/body/item/tokenCount").asInt());
		assertEquals(2, calls.size());
		assertEquals("https://ai.example.test/v1/chat/completions", calls.get(0)[0]);
		assertEquals("Bearer " + apiKey, calls.get(0)[1]);
		// 테이블 / 컬럼 이름은 보내고 데이터는 보내지 않는다
		assertTrue(calls.get(0)[2].contains("API_TEST") && calls.get(0)[2].contains("NAME"), "prompt : " + calls.get(0)[2]);
		// 프롬프트 문구(예: "up to three short sentences")와 겹치지 않게 데이터에만 있는 값으로 본다
		assertFalse(calls.get(0)[2].contains("rowdata-three"), "row data sent");
		assertTrue(calls.get(1)[2].contains("rejected by the SQL checker"));
		assertFalse(generated.toString().contains(apiKey), "api key leaked");

		// 같은 요청 ID 는 거부한다
		JsonNode duplicate = json(mockMvc.perform(post(base + "/sql/generate").session(session).with(csrf())
				.param("message", "다시").param("requestId", "req-00000001")).andReturn());
		assertEquals("DUPLICATE", duplicate.at("/body/item/failCode").asText());

		// 선택 영역 수정 : 조각을 선택 위치에 넣은 전체 SQL 을 돌려준다. 이전 대화가 프롬프트에 들어간다
		String current = "select ID, NAME from API_TEST where ID = 1";
		int start = current.indexOf("ID = 1");
		answers.add("{\"status\":\"SUCCESS\",\"selectionSql\":\"ID in (1, 2)\",\"explanation\":\"조건 변경\"}");
		JsonNode refined = json(mockMvc.perform(post(base + "/sql/refine").session(session).with(csrf())
				.param("message", "1, 2 로").param("currentSql", current).param("selectedSql", "ID = 1")
				.param("selectionStart", String.valueOf(start)).param("selectionEnd", String.valueOf(current.length()))).andReturn());
		assertEquals("select ID, NAME from API_TEST where ID in (1, 2)", refined.at("/body/item/sql").asText(), "response : " + refined);
		assertEquals("ID in (1, 2)", refined.at("/body/item/selectionSql").asText());
		assertTrue(calls.get(2)[2].contains("API_TEST 목록"), "history : " + calls.get(2)[2]);

		// 오류 수정
		answers.add("{\"status\":\"SUCCESS\",\"sql\":\"select NAME from API_TEST\",\"explanation\":\"컬럼 이름 수정\"}");
		JsonNode fixed = json(mockMvc.perform(post(base + "/sql/fix").session(session).with(csrf())
				.param("sql", "select NAMEE from API_TEST").param("errorMessage", "Column NAMEE not found")).andReturn());
		assertEquals("select NAME from API_TEST", fixed.at("/body/item/sql").asText(), "response : " + fixed);
		assertTrue(calls.get(3)[2].contains("Column NAMEE not found"));

		// Provider 오류 : 질문은 FAILED 로 남고 오류 본문은 응답에 없다
		org.mockito.Mockito.when(aiHttpTransport.post(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyMap(),
				org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyInt())).thenReturn(new AiHttpTransport.Response(401, "{\"error\":\"bad key detail\"}"));
		JsonNode failed = json(mockMvc.perform(post(base + "/sql/generate").session(session).with(csrf()).param("message", "실패")).andReturn());
		assertEquals("FAILED", failed.at("/body/item/resultStatus").asText());
		assertEquals("AUTH", failed.at("/body/item/failCode").asText());
		assertFalse(failed.toString().contains("bad key detail"));

		// 대화 이력(오래된 것부터). 질문 4 + 답 3
		JsonNode history = json(mockMvc.perform(get(base + "/messages").session(session)).andReturn());
		assertSuccess(history);
		assertEquals(7, history.at("/body/item/items").size(), "history : " + history);
		assertEquals("USER", history.at("/body/item/items/0/role").asText());
		assertEquals("API_TEST 목록", history.at("/body/item/items/0/content/message").asText());
		assertEquals("select ID, NAME from API_TEST", history.at("/body/item/items/1/content/sql").asText());
		assertTrue(history.at("/body/item/items/2/content/selectionOnly").asBoolean());
		assertEquals("FAILED", history.at("/body/item/items/6/status").asText());
		assertFalse(history.at("/body/item/hasMore").asBoolean());

		// 쪽 나누기 : 최신 3건, 그 이전 쪽
		JsonNode page1 = json(mockMvc.perform(get(base + "/messages").session(session).param("limit", "3")).andReturn());
		assertEquals(3, page1.at("/body/item/items").size());
		assertTrue(page1.at("/body/item/hasMore").asBoolean());
		JsonNode page2 = json(mockMvc.perform(get(base + "/messages").session(session).param("limit", "3")
				.param("cursor", page1.at("/body/item/nextCursor").asText())).andReturn());
		assertEquals(3, page2.at("/body/item/items").size());
		assertEquals(history.at("/body/item/items/1/messageId").asText(), page2.at("/body/item/items/0/messageId").asText());

		// 초기화
		JsonNode reset = json(mockMvc.perform(delete(base + "/messages").session(session).with(csrf())).andReturn());
		assertEquals(7, reset.at("/body/item").asInt(), "reset : " + reset);
		assertEquals(0, aiChatMessageRepository.count());
		} finally {
			aiModelRouter.setTransport(originalTransport);
		}
	}

	@Test
	void invalidConuidIsRejected() throws Exception {
		MockHttpSession session = login();
		String conuid = findConuid(session);

		// 로그인 사용자의 DB 목록에 없는 conuid
		JsonNode invalid = json(mockMvc.perform(get("/api/databases/not-my-db/workspace").session(session)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), invalid.at("/header/resultCode").asInt(), "invalid conuid : " + invalid);

		// 경로 conuid 와 다른 conuid 파라미터(검사 값과 사용 값이 달라지는 요청)
		JsonNode mismatch = json(mockMvc.perform(get("/api/databases/" + conuid + "/workspace").param("conuid", "other")
				.session(session)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), mismatch.at("/header/resultCode").asInt(), "conuid mismatch : " + mismatch);
	}

	/**
	 * 읽기 전용 DB(VTCONNECTION.ONLY_SELECT_YN = Y)는 SELECT 만 실행한다.
	 * 관리자가 값을 바꾸면 접속 정보를 다시 읽으므로 이미 로그인한 세션에도 바로 적용된다.
	 */
	@Test
	void readOnlyDatabaseRunsSelectOnly() throws Exception {
		MockHttpSession session = login();
		String base = "/api/databases/" + findConuid(session);

		assertEquals(ResultStatusCode.SUCCESS.getCode(), json(execute(session, base, "create table ZT_READ_ONLY (ID int)")).at("/header/resultCode").asInt());
		setOnlySelect("Y");
		try {
			JsonNode workspace = json(mockMvc.perform(get(base + "/workspace").session(session)).andReturn());
			assertTrue(workspace.toString().contains("\"onlySelect\":true"), "workspace : " + workspace);

			JsonNode select = json(execute(session, base, "select * from ZT_READ_ONLY"));
			assertEquals(ResultStatusCode.SUCCESS.getCode(), select.at("/header/resultCode").asInt(), "select : " + select);

			for (String sql : new String[] { "insert into ZT_READ_ONLY (ID) values (1)", "update ZT_READ_ONLY set ID = 2", "delete from ZT_READ_ONLY"
					, "drop table ZT_READ_ONLY", "create table ZT_READ_ONLY2 (ID int)", "select * from ZT_READ_ONLY;\ninsert into ZT_READ_ONLY (ID) values (3)" }) {
				JsonNode blocked = json(execute(session, base, sql));
				assertNotEquals(ResultStatusCode.SUCCESS.getCode(), blocked.at("/header/resultCode").asInt(), sql + " : " + blocked);
				assertTrue(blocked.at("/header/resultMessage").asText().contains("read only"), sql + " : " + blocked);
			}

			// 데이터 수정도 막는다
			JsonNode edit = json(mockMvc.perform(post(base + "/data-edit/apply").session(session).with(csrf())
					.param("objectName", "ZT_READ_ONLY")
					.param("rows", "[{\"action\":\"INSERT\",\"values\":{\"ID\":\"9\"}}]")).andReturn());
			assertNotEquals(ResultStatusCode.SUCCESS.getCode(), edit.at("/header/resultCode").asInt(), "data edit : " + edit);
			assertTrue(edit.at("/header/resultMessage").asText().contains("read only"), "data edit : " + edit);
		} finally {
			setOnlySelect("N");
		}

		// 막힌 문장은 하나도 실행되지 않았다
		JsonNode rows = json(execute(session, base, "select count(*) as CNT from ZT_READ_ONLY"));
		assertEquals(0, rows.at("/body/list/0/data/0").elements().next().asInt(), "rows : " + rows);
		assertEquals(ResultStatusCode.SUCCESS.getCode(), json(execute(session, base, "drop table ZT_READ_ONLY")).at("/header/resultCode").asInt());
	}

	private void setOnlySelect(String yn) throws Exception {
		DBConnectionEntity conn = dbConnectionEntityRepository.findByVconnid(vconnid);
		conn.setOnlySelectYn(yn);
		dbConnectionEntityRepository.saveAndFlush(conn);
		com.varsql.core.connection.ConnectionInfoManager.getInstance().getConnectionInfo(vconnid, true);
	}

	@Test
	void stateChangingApiRequiresCsrf() throws Exception {
		MockHttpSession session = login();
		String conuid = findConuid(session);

		MvcResult mvcResult = mockMvc.perform(post("/api/databases/" + conuid + "/sql/execute").session(session)
				.param("sql", "select 1")).andReturn();

		JsonNode result = json(mvcResult);
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), result.at("/header/resultCode").asInt(), "csrf : " + result);
		assertEquals(null, result.at("/body/list").isMissingNode() ? null : result.at("/body/list"), "csrf 없는 요청은 실행되지 않아야 한다");
	}

	/** 이어 읽기 : offset 만큼 건너뛴 다음 행부터 limit 만큼 읽는다. 끝을 넘으면 빈 결과 */
	@Test
	void sqlExecuteSkipsOffsetRows() throws Exception {
		MockHttpSession session = login();
		String conuid = findConuid(session);
		String sql = "select x from system_range(1, 25) order by x";

		assertEquals(java.util.List.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), executeFirstColumn(session, conuid, sql, 10, null));
		assertEquals(java.util.List.of(11, 12, 13, 14, 15, 16, 17, 18, 19, 20), executeFirstColumn(session, conuid, sql, 10, 10));
		assertEquals(java.util.List.of(21, 22, 23, 24, 25), executeFirstColumn(session, conuid, sql, 10, 20));
		assertEquals(java.util.List.of(), executeFirstColumn(session, conuid, sql, 10, 30));
		// 음수는 0 으로 본다
		assertEquals(java.util.List.of(1, 2, 3), executeFirstColumn(session, conuid, sql, 3, -5));
	}

	private java.util.List<Integer> executeFirstColumn(MockHttpSession session, String conuid, String sql, int limit, Integer offset) throws Exception {
		org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request = post("/api/databases/" + conuid + "/sql/execute").session(session).with(csrf())
				.param("sql", sql).param("limit", String.valueOf(limit));
		if (offset != null) request.param("offset", String.valueOf(offset));
		JsonNode result = json(mockMvc.perform(request).andReturn());
		assertEquals(ResultStatusCode.SUCCESS.getCode(), result.at("/header/resultCode").asInt(), "execute : " + result);
		java.util.List<Integer> values = new java.util.ArrayList<>();
		for (JsonNode row : result.at("/body/list/0/data")) values.add(row.elements().next().asInt());
		return values;
	}

	@Test
	void guestCannotAccessDatabaseApi() throws Exception {
		MockHttpSession session = login();

		// 로그인 사용자 권한과 무관하게 다른 사용자 영역(/api/guest) 은 GUEST 권한이 필요하다
		JsonNode result = json(mockMvc.perform(get("/api/guest/anything").session(session)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), result.at("/header/resultCode").asInt(), "guest api : " + result);
	}

	/**
	 * DB 탭 저장 / 복원(기존 connTabInfo, 메인 화면 conTabInfo): 추가 → 가운데 탭 닫기 → 맨 앞으로 옮기기 → 보기.
	 * 가운데 탭을 닫으면 다음 탭이 닫은 탭의 앞 탭을 가리켜야 순서가 이어진다(기존 del 인자 순서 버그).
	 */
	@Test
	void connectionTabsPersist() throws Exception {
		for (String name : new String[] { "api-tab-b", "api-tab-c" }) {
			DBConnectionEntity extra = TestDataFactory.connectionBuilder(provider).vname(name).vurl(TARGET_DB_URL).vid("sa").vpw("").build();
			setRegUpdId(extra);
			dbConnectionEntityRepository.save(extra);
		}
		entityManager.flush();
		entityManager.clear();

		MockHttpSession session = login();
		java.util.Map<String, String> conuids = new java.util.HashMap<>();
		JsonNode connections = json(mockMvc.perform(get("/api/user/connections").session(session)).andReturn());
		for (JsonNode item : connections.at("/body/list")) {
			conuids.put(item.path("name").asText(), item.path("conuid").asText());
		}
		String a = conuids.get(DB_NAME), b = conuids.get("api-tab-b"), c = conuids.get("api-tab-c");
		assertNotNull(b, "connections : " + connections);
		assertNotNull(c, "connections : " + connections);

		saveTab(session, a, "add", "prevConuid", "");
		saveTab(session, b, "add", "prevConuid", a);
		saveTab(session, c, "add", "prevConuid", b);
		assertEquals(java.util.List.of(a, b, c), tabOrder(session));
		assertEquals(c, viewedTab(session));

		// 가운데 탭 닫기: c 가 a 뒤로 이어진다
		saveTab(session, b, "del");
		assertEquals(java.util.List.of(a, c), tabOrder(session));
		// 이미 닫은 탭을 다시 닫아도 오류가 아니다
		saveTab(session, b, "del");

		// c 를 맨 앞으로(firstConuid 는 원래 첫 탭)
		saveTab(session, c, "moveTab", "prevConuid", "", "firstConuid", a);
		assertEquals(java.util.List.of(c, a), tabOrder(session));

		saveTab(session, a, "view");
		assertEquals(a, viewedTab(session));

		// 이미 있는 탭을 다시 추가해도 하나만 남는다
		saveTab(session, a, "add", "prevConuid", a);
		assertEquals(java.util.List.of(c, a), tabOrder(session));
	}

	private void saveTab(MockHttpSession session, String conuid, String mode, String... params) throws Exception {
		MockHttpServletRequestBuilder request = put("/api/databases/" + conuid + "/tab").session(session).with(csrf()).param("mode", mode);
		for (int i = 0; i + 1 < params.length; i += 2) {
			request.param(params[i], params[i + 1]);
		}
		assertSuccess(json(mockMvc.perform(request).andReturn()));
		entityManager.flush();
		entityManager.clear();
	}

	private JsonNode connectionTabs(MockHttpSession session) throws Exception {
		JsonNode tabs = json(mockMvc.perform(get("/api/user/connection-tabs").session(session)).andReturn());
		assertSuccess(tabs);
		return tabs.at("/body/list");
	}

	private java.util.List<String> tabOrder(MockHttpSession session) throws Exception {
		java.util.List<String> order = new java.util.ArrayList<>();
		connectionTabs(session).forEach((item) -> order.add(item.path("conuid").asText()));
		return order;
	}

	private String viewedTab(MockHttpSession session) throws Exception {
		for (JsonNode item : connectionTabs(session)) {
			if (item.path("viewYn").asBoolean()) {
				return item.path("conuid").asText();
			}
		}
		return null;
	}

	/** 설치 화면이 테스트 DB 에 쓰는 H2 드라이버 jar(main resources) 절대 경로 */
	private static String h2DriverJarPath() {
		try {
			return new ClassPathResource("db/test/lib/h2-2.5.252.jar").getFile().getAbsolutePath();
		} catch (Exception e) {
			throw new IllegalStateException("h2 driver jar not found", e);
		}
	}

	/** ERD 저장: 버전이 늘고, 바뀌기 전 값이 이력에 남고, 버전이 어긋난 저장은 거절된다 */
	@Test
	void erdSaveKeepsHistory() throws Exception {
		MockHttpSession session = login();
		String base = "/api/databases/" + findConuid(session) + "/erd";

		JsonNode empty = json(mockMvc.perform(get(base).session(session)).andReturn());
		assertSuccess(empty);
		assertTrue(empty.at("/body/item").isMissingNode() || empty.at("/body/item").isNull(), "저장 전에는 값이 없다 : " + empty);

		JsonNode first = json(mockMvc.perform(post(base).session(session).with(csrf()).param("erdVal", "{\"n\":1}").param("version", "0")).andReturn());
		assertSuccess(first);
		assertEquals(1, first.at("/body/item/version").asLong());

		JsonNode second = json(mockMvc.perform(post(base).session(session).with(csrf()).param("erdVal", "{\"n\":2}").param("version", "1")).andReturn());
		assertSuccess(second);
		assertEquals(2, second.at("/body/item/version").asLong());

		// 옛 버전으로 저장(그 사이 다른 사람이 저장한 경우) → 409, 값은 그대로
		JsonNode stale = json(mockMvc.perform(post(base).session(session).with(csrf()).param("erdVal", "{\"n\":9}").param("version", "1")).andReturn());
		assertEquals(409, stale.at("/header/resultCode").asInt(), "stale : " + stale);
		assertEquals(2, stale.at("/body/item/version").asLong());
		JsonNode notJson = json(mockMvc.perform(post(base).session(session).with(csrf()).param("erdVal", "not json").param("version", "2")).andReturn());
		assertEquals(422, notJson.at("/header/resultCode").asInt(), "not json : " + notJson);

		JsonNode current = json(mockMvc.perform(get(base).session(session)).andReturn());
		assertEquals("{\"n\":2}", current.at("/body/item/erdVal").asText());
		assertEquals(2, current.at("/body/item/version").asLong());
		assertTrue(current.at("/body/item/updName").asText().contains(LOGIN_ID), "current : " + current);

		// 이력: 바뀌기 전 값(버전 1) 하나
		JsonNode histories = json(mockMvc.perform(get(base + "/histories").session(session)).andReturn());
		assertSuccess(histories);
		assertEquals(1, histories.at("/body/list").size(), "histories : " + histories);
		assertEquals(1, histories.at("/body/list/0/version").asLong());
		assertTrue(histories.at("/body/list/0/erdVal").isMissingNode(), "목록에는 ERD 값이 없다");
		long histSeq = histories.at("/body/list/0/histSeq").asLong();

		JsonNode history = json(mockMvc.perform(get(base + "/histories/" + histSeq).session(session)).andReturn());
		assertSuccess(history);
		assertEquals("{\"n\":1}", history.at("/body/item/erdVal").asText());
		JsonNode noHistory = json(mockMvc.perform(get(base + "/histories/999999999").session(session)).andReturn());
		assertEquals(404, noHistory.at("/header/resultCode").asInt());
	}

	private MockHttpSession login() throws Exception {
		MvcResult mvcResult = mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", LOGIN_ID)
				.param("vsql_login_password", LOGIN_PW)
				.with(csrf())).andReturn();

		JsonNode result = json(mvcResult);
		assertSuccess(result);
		assertEquals(LOGIN_ID, result.at("/body/item/uid").asText(), "login : " + result);

		MockHttpSession session = (MockHttpSession) mvcResult.getRequest().getSession(false);
		assertNotNull(session);
		return session;
	}

	private String findConuid(MockHttpSession session) throws Exception {
		JsonNode connections = json(mockMvc.perform(get("/api/user/connections").session(session)).andReturn());
		assertSuccess(connections);

		for (JsonNode item : connections.at("/body/list")) {
			if (DB_NAME.equals(item.path("name").asText())) {
				return item.path("conuid").asText();
			}
		}
		throw new AssertionError("connection not found : " + connections);
	}

	private MvcResult execute(MockHttpSession session, String base, String sql) throws Exception {
		MockHttpServletRequestBuilder request = post(base + "/sql/execute").session(session).with(csrf())
				.param("sql", sql)
				.param("limit", "100")
				.param("requid$$", UUID.randomUUID().toString());
		return mockMvc.perform(request).andReturn();
	}

	private boolean containsName(JsonNode list, String name) {
		for (JsonNode item : list) {
			if (name.equalsIgnoreCase(item.path("name").asText())) {
				return true;
			}
		}
		return false;
	}

	private void assertSuccess(JsonNode result) {
		assertEquals(ResultStatusCode.SUCCESS.getCode(), result.at("/header/resultCode").asInt(), "response : " + result);
	}

	private JsonNode json(MvcResult mvcResult) throws Exception {
		String content = mvcResult.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
		assertFalse(content.isEmpty(), "empty response status : " + mvcResult.getResponse().getStatus()
				+ ", forward : " + mvcResult.getResponse().getForwardedUrl());
		return objectMapper.readTree(content);
	}
}
