package com.varsql.web.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.time.Instant;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.util.AopTestUtils;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.configuration.Configuration;
import com.varsql.test.BaseTestCase;
import com.varsql.web.VarsqlApplication;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.otp.TotpEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.user.TotpRecoveryRepository;
import com.varsql.web.repository.user.TotpRepository;
import com.varsql.web.repository.user.UserInfoRepository;
import com.varsql.web.security.LoginOtpService;

import jakarta.mail.internet.MimeMessage;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

/**
 * 로그인 추가 인증(OTP) 통합 테스트 : 인증 앱 등록 · 코드 · 복구 코드 · 이메일 코드 · 잠금 · 사용자별 정책 · 내용 템플릿.
 * 메일은 보내지 않는다(JavaMailSender 를 가짜로 바꾼다). 테스트 데이터는 트랜잭션 롤백으로 지운다.
 */
@SpringBootTest(classes = VarsqlApplication.class)
@AutoConfigureMockMvc
@Transactional
class LoginOtpApiTest extends BaseTestCase {

	private static final String OTP_ENABLED = "varsql.login.otp.enabled";
	private static final String PW = "Api-test-1234";
	private static final String MANAGER_ID = "otpmanager";
	private static final String ADMIN_ID = "otpadmin";
	private static final String USER_ID = "otpuser";

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private MockMvc mockMvc;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	private UserInfoRepository userInfoRepository;

	@Autowired
	private TotpRepository totpRepository;

	@Autowired
	private TotpRecoveryRepository totpRecoveryRepository;

	@Autowired
	private LoginOtpService loginOtpService;

	/**
	 * 가짜 메일 발송기. @MockitoBean 으로 bean 을 바꾸면 이 클래스만 다른 Spring 컨텍스트를 쓰게 되어,
	 * 정적 싱글턴(ConnectionInfoManager 의 DAO 등)이 그 컨텍스트를 가리킨 채 남아 뒤의 API 테스트가 깨진다(2026-12-28).
	 * 그래서 컨텍스트는 그대로 두고 LoginOtpService 의 발송기만 테스트 동안 바꾼다.
	 */
	private JavaMailSender mailSender;
	private Object originalMailSender;

	@BeforeEach
	void setUp() {
		saveUser(MANAGER_ID, "MANAGER");
		saveUser(ADMIN_ID, "ADMIN");
		saveUser(USER_ID, "USER");
		entityManager.flush();
		entityManager.clear();
		mailSender = mock(JavaMailSender.class);
		Object service = AopTestUtils.getUltimateTargetObject(loginOtpService);
		originalMailSender = ReflectionTestUtils.getField(service, "mail");
		ReflectionTestUtils.setField(service, "mail", mailSender);
		when(mailSender.createMimeMessage()).thenAnswer(invocation -> new MimeMessage((jakarta.mail.Session) null));
		otp(false);
	}

	@AfterEach
	void tearDown() {
		configProperties().remove(OTP_ENABLED);
		Object service = AopTestUtils.getUltimateTargetObject(loginOtpService);
		ReflectionTestUtils.setField(service, "mail", originalMailSender);
	}

	@Test
	void otpOffLoginNeedsPasswordOnly() throws Exception {
		JsonNode result = login(new MockHttpSession(), USER_ID, PW, null, null);
		assertSuccess(result);
		assertEquals(USER_ID, result.at("/body/item/uid").asText(), "login : " + result);
		assertFalse(result.at("/body/item").has("otpStatus"));
	}

	/** 저장된 언어가 없는 사용자(가입 때 언어를 받지 않음)는 로그인한 화면의 언어가 사용자 언어로 저장된다 */
	@Test
	void userWithoutLanguageGetsLoginScreenLanguage() throws Exception {
		assertNull(userInfoRepository.findByUid(USER_ID).getLang());

		JsonNode first = json(mockMvc.perform(loginRequest(new MockHttpSession(), USER_ID, PW, null, null).header("Accept-Language", "ko")).andReturn());
		assertSuccess(first);
		assertEquals("ko", first.at("/body/item/locale").asText(), "login : " + first);
		assertEquals("ko", userInfoRepository.findByUid(USER_ID).getLang());

		// 한 번 정해진 언어는 다른 언어 화면으로 로그인해도 바뀌지 않는다
		JsonNode second = json(mockMvc.perform(loginRequest(new MockHttpSession(), USER_ID, PW, null, null).header("Accept-Language", "ja-JP,ja;q=0.9")).andReturn());
		assertEquals("ko", second.at("/body/item/locale").asText(), "login : " + second);
		assertEquals("ko", userInfoRepository.findByUid(USER_ID).getLang());
	}

	@Test
	void wrongPasswordDoesNotStartOtp() throws Exception {
		otp(true);
		MvcResult mvcResult = mockMvc.perform(loginRequest(new MockHttpSession(), USER_ID, "wrong-password", null, null)).andReturn();
		assertEquals(401, mvcResult.getResponse().getStatus());
		JsonNode result = json(mvcResult);
		assertEquals(ResultStatusCode.LOGIN_INVALID.getCode(), result.at("/header/resultCode").asInt(), "wrong password : " + result);
		assertFalse(result.toString().contains("otpStatus"));
		assertFalse(result.toString().contains("setupKey"));
	}

	@Test
	void firstLoginRegistersAuthenticatorAndIssuesRecoveryCodes() throws Exception {
		otp(true);
		MockHttpSession session = new MockHttpSession();

		// 비밀번호만 : 로그인되지 않고 인증 앱 등록 키를 받는다
		JsonNode setup = login(session, USER_ID, PW, null, null);
		assertSuccess(setup);
		assertEquals("SETUP", setup.at("/body/item/otpStatus").asText(), "setup : " + setup);
		String key = setup.at("/body/item/setupKey").asText();
		assertTrue(key.matches("[A-Z2-7]{32}"), "setup key : " + setup);
		assertFalse(setup.at("/body/item").has("uid"));
		// 아직 로그인 전이다 : 로그인이 필요한 API 는 열리지 않는다
		MvcResult notLoggedIn = mockMvc.perform(get("/api/user/connections").header("X-Requested-With", "XMLHttpRequest").session(session)).andReturn();
		// (MockMvc 에서는 로그인 화면으로 넘기는 응답이 200 · 빈 본문으로 보인다)
		assertTrue(notLoggedIn.getResponse().getStatus() != 200 || notLoggedIn.getResponse().getContentAsString().isEmpty(),
				"아직 로그인 전 : " + notLoggedIn.getResponse().getContentAsString());

		// 비밀키는 DB 에 암호문으로만 있다
		entityManager.flush();
		entityManager.clear();
		String viewid = userInfoRepository.findByUid(USER_ID).getViewid();
		TotpEntity pending = totpRepository.findById(viewid).orElseThrow();
		assertEquals(null, pending.getActiveSecret());
		assertFalse(entityManager.createNativeQuery("select PENDING_SECRET_ENC from VTUSER_TOTP where USER_ID = :id").setParameter("id", viewid)
				.getSingleResult().toString().contains(key), "평문 키가 DB 에 있다");

		// 틀린 코드
		JsonNode invalid = login(session, USER_ID, PW, "confirm", wrongCode(key));
		assertEquals("INVALID", invalid.at("/body/item/otpStatus").asText(), "invalid : " + invalid);

		// 맞는 코드 : 로그인되고 복구 코드 10개를 한 번 받는다
		// 쓴 시간 구간을 기억해 둔다(뒤에서 지금 시각으로 다시 계산하면 구간이 넘어갔을 때 다른 코드가 된다)
		long usedStep = Instant.now().getEpochSecond() / 30;
		String usedCode = LoginOtpService.totp(key, usedStep);
		MvcResult doneResult = mockMvc.perform(loginRequest(session, USER_ID, PW, "confirm", usedCode)).andReturn();
		JsonNode done = json(doneResult);
		assertSuccess(done);
		// 이제는 로그인이 필요한 API 가 열린다
		JsonNode connections = json(mockMvc.perform(get("/api/user/connections").header("X-Requested-With", "XMLHttpRequest")
				.session((MockHttpSession) doneResult.getRequest().getSession(false))).andReturn());
		assertSuccess(connections);
		assertEquals(USER_ID, done.at("/body/item/uid").asText(), "done : " + done);
		assertEquals(10, done.at("/body/item/recoveryCodes").size(), "recovery codes : " + done);
		String recovery = done.at("/body/item/recoveryCodes/0").asText();
		assertTrue(recovery.matches("[0-9a-f]{24}"));
		entityManager.flush();
		entityManager.clear();
		assertEquals(10, totpRecoveryRepository.countByUserIdAndUsedDtIsNull(viewid));
		assertFalse(totpRecoveryRepository.findByUserIdAndUsedDtIsNull(viewid).get(0).getCodeHash().contains(recovery), "복구 코드 원문이 DB 에 있다");

		// 다음 로그인 : 코드를 물어본다. 방금 쓴 시간 구간의 코드는 다시 쓸 수 없다
		MockHttpSession second = new MockHttpSession();
		JsonNode required = login(second, USER_ID, PW, null, null);
		assertEquals("REQUIRED", required.at("/body/item/otpStatus").asText(), "required : " + required);
		assertTrue(required.at("/body/item/appAvailable").asBoolean());
		assertTrue(required.at("/body/item/setupKey").isNull());
		assertEquals("INVALID", login(second, USER_ID, PW, "app", usedCode).at("/body/item/otpStatus").asText(), "같은 코드 재사용");
		JsonNode byApp = login(second, USER_ID, PW, "app", LoginOtpService.totp(key, usedStep + 1));
		assertEquals(USER_ID, byApp.at("/body/item/uid").asText(), "app login : " + byApp);
		assertFalse(byApp.at("/body/item").has("recoveryCodes"));

		// 복구 코드 : 한 번만 쓸 수 있다
		MockHttpSession third = new MockHttpSession();
		login(third, USER_ID, PW, null, null);
		JsonNode byRecovery = login(third, USER_ID, PW, "recovery", recovery);
		assertEquals(USER_ID, byRecovery.at("/body/item/uid").asText(), "recovery login : " + byRecovery);
		MockHttpSession fourth = new MockHttpSession();
		login(fourth, USER_ID, PW, null, null);
		assertEquals("INVALID", login(fourth, USER_ID, PW, "recovery", recovery).at("/body/item/otpStatus").asText(), "복구 코드 재사용");
		entityManager.flush();
		entityManager.clear();
		assertEquals(9, totpRecoveryRepository.countByUserIdAndUsedDtIsNull(viewid));
	}

	@Test
	void otpCodeFromAnotherSessionIsRejected() throws Exception {
		otp(true);
		MockHttpSession session = new MockHttpSession();
		String key = login(session, USER_ID, PW, null, null).at("/body/item/setupKey").asText();

		// 다른 브라우저 세션에서 같은 코드를 보내면 새 요청으로 처리되어 등록 키가 바뀐다(앞의 키는 확인되지 않는다)
		JsonNode other = login(new MockHttpSession(), USER_ID, PW, "confirm", code(key, 0));
		assertEquals("SETUP", other.at("/body/item/otpStatus").asText(), "other session : " + other);
		assertNotEquals(key, other.at("/body/item/setupKey").asText());
	}

	@Test
	void fiveFailuresLockOtp() throws Exception {
		otp(true);
		MockHttpSession session = new MockHttpSession();
		String key = login(session, USER_ID, PW, null, null).at("/body/item/setupKey").asText();
		for (int i = 0; i < 4; i++) {
			assertEquals("INVALID", login(session, USER_ID, PW, "confirm", wrongCode(key)).at("/body/item/otpStatus").asText(), i + "번째 실패");
		}
		assertEquals("LOCKED", login(session, USER_ID, PW, "confirm", wrongCode(key)).at("/body/item/otpStatus").asText());
		// 잠긴 동안에는 맞는 코드도 받지 않는다
		JsonNode locked = login(session, USER_ID, PW, "confirm", code(key, 0));
		assertEquals("LOCKED", locked.at("/body/item/otpStatus").asText(), "locked : " + locked);

		// 매니저가 초기화하면 다시 등록부터 한다
		otp(false);
		MockHttpSession manager = sessionOf(MANAGER_ID);
		otp(true);
		String viewid = userInfoRepository.findByUid(USER_ID).getViewid();
		JsonNode detail = json(mockMvc.perform(get("/api/manager/users/" + viewid + "/otp").session(manager)).andReturn());
		assertSuccess(detail);
		assertTrue(detail.at("/body/item/locked").asBoolean(), "detail : " + detail);
		assertTrue(detail.at("/body/item/enabled").asBoolean());
		assertFalse(detail.toString().contains(key), "비밀키가 응답에 있다");
		JsonNode reset = json(mockMvc.perform(post("/api/manager/users/" + viewid + "/otp/reset").session(manager).with(csrf())).andReturn());
		assertSuccess(reset);
		assertFalse(reset.at("/body/item/locked").asBoolean(), "reset : " + reset);
		entityManager.flush();
		entityManager.clear();
		assertEquals("SETUP", login(new MockHttpSession(), USER_ID, PW, null, null).at("/body/item/otpStatus").asText());
	}

	@Test
	void managerCanExemptUserAndApiNeedsManager() throws Exception {
		MockHttpSession manager = sessionOf(MANAGER_ID);
		MockHttpSession user = sessionOf(USER_ID);
		String viewid = userInfoRepository.findByUid(USER_ID).getViewid();

		JsonNode byUser = json(mockMvc.perform(get("/api/manager/users/" + viewid + "/otp").session(user)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "user → otp api : " + byUser);

		// 기본값 : 필수, 인증 앱만
		JsonNode detail = json(mockMvc.perform(get("/api/manager/users/" + viewid + "/otp").session(manager)).andReturn());
		assertSuccess(detail);
		assertFalse(detail.at("/body/item/enabled").asBoolean(), "detail : " + detail);
		assertTrue(detail.at("/body/item/required").asBoolean());
		assertTrue(detail.at("/body/item/totpAllowed").asBoolean());
		assertFalse(detail.at("/body/item/emailAllowed").asBoolean());
		assertFalse(detail.at("/body/item/appRegistered").asBoolean());

		// 필수인데 수단이 없으면 저장하지 않는다
		JsonNode invalid = json(mockMvc.perform(policy(manager, viewid, "Y", "N", "N")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalid.at("/header/resultCode").asInt(), "invalid : " + invalid);

		// 사용 안 함 : 전역 설정이 켜져 있어도 비밀번호만으로 로그인한다
		JsonNode saved = json(mockMvc.perform(policy(manager, viewid, "N", "Y", "N")).andReturn());
		assertSuccess(saved);
		assertFalse(saved.at("/body/item/required").asBoolean(), "saved : " + saved);
		entityManager.flush();
		entityManager.clear();
		otp(true);
		JsonNode login = login(new MockHttpSession(), USER_ID, PW, null, null);
		assertEquals(USER_ID, login.at("/body/item/uid").asText(), "exempt login : " + login);
		// 정책이 없는 다른 사용자는 OTP 를 거친다
		assertEquals("SETUP", login(new MockHttpSession(), ADMIN_ID, PW, null, null).at("/body/item/otpStatus").asText());
	}

	@Test
	void emailCodeLoginUsesContentTemplate() throws Exception {
		MockHttpSession manager = sessionOf(MANAGER_ID);
		MockHttpSession admin = sessionOf(ADMIN_ID);
		String viewid = userInfoRepository.findByUid(USER_ID).getViewid();
		assertSuccess(json(mockMvc.perform(policy(manager, viewid, "Y", "N", "Y")).andReturn()));

		// 내용 템플릿 : 관리자만. 등록 → 미리보기 → 수정
		JsonNode byManager = json(mockMvc.perform(get("/api/admin/content-templates").session(manager)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byManager.at("/header/resultCode").asInt(), "manager → template api : " + byManager);
		JsonNode badId = json(mockMvc.perform(template(post("/api/admin/content-templates"), admin, "bad id!", "코드 ${otpCode}")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badId.at("/header/resultCode").asInt(), "bad id : " + badId);
		// 설치 때 들어가는 기본 템플릿(varsql_13.xml)이 있고 본문에 코드 변수가 있다. 등록부터 확인하려고 지운다
		JsonNode seed = json(mockMvc.perform(get("/api/admin/content-templates/" + LoginOtpService.OTP_EMAIL_TEMPLATE_ID).session(admin)).andReturn());
		if (seed.at("/body/item/templateId").asText().equals(LoginOtpService.OTP_EMAIL_TEMPLATE_ID)) {
			assertTrue(seed.at("/body/item/templateCont").asText().contains("${otpCode}"), "seed : " + seed);
			assertSuccess(json(mockMvc.perform(delete("/api/admin/content-templates/" + LoginOtpService.OTP_EMAIL_TEMPLATE_ID).session(admin).with(csrf())).andReturn()));
		}
		JsonNode created = json(mockMvc.perform(template(post("/api/admin/content-templates"), admin, LoginOtpService.OTP_EMAIL_TEMPLATE_ID, "코드 없음")).andReturn());
		assertSuccess(created);
		JsonNode duplicated = json(mockMvc.perform(template(post("/api/admin/content-templates"), admin, LoginOtpService.OTP_EMAIL_TEMPLATE_ID, "x")).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), duplicated.at("/header/resultCode").asInt(), "duplicated : " + duplicated);
		JsonNode preview = json(mockMvc.perform(post("/api/admin/content-templates/preview").session(admin).with(csrf())
				.param("sendSubject", "[테스트] ${otpCode}").param("templateCont", "${expiresMinutes}분 / ${unknown}")).andReturn());
		assertEquals("[테스트] 123456", preview.at("/body/item/subject").asText(), "preview : " + preview);
		assertEquals("5분 / ${unknown}", preview.at("/body/item/content").asText());
		assertSuccess(json(mockMvc.perform(template(put("/api/admin/content-templates/" + LoginOtpService.OTP_EMAIL_TEMPLATE_ID), admin,
				LoginOtpService.OTP_EMAIL_TEMPLATE_ID, "인증 코드는 ${otpCode} 입니다. ${expiresMinutes}분 안에 입력하세요.")).andReturn()));
		JsonNode list = json(mockMvc.perform(get("/api/admin/content-templates").session(admin)).andReturn());
		assertEquals(1, list.at("/body/list").size(), "list : " + list);
		entityManager.flush();
		entityManager.clear();

		otp(true);
		MockHttpSession session = new MockHttpSession();
		JsonNode required = login(session, USER_ID, PW, null, null);
		assertEquals("REQUIRED", required.at("/body/item/otpStatus").asText(), "required : " + required);
		assertTrue(required.at("/body/item/emailAvailable").asBoolean());
		assertFalse(required.at("/body/item/appAvailable").asBoolean());

		// 보내기 전에는 어떤 코드도 맞지 않는다
		assertEquals("INVALID", login(session, USER_ID, PW, "email", "000000").at("/body/item/otpStatus").asText());

		JsonNode sent = login(session, USER_ID, PW, "send", null);
		assertEquals("SENT", sent.at("/body/item/otpStatus").asText(), "sent : " + sent);
		ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
		verify(mailSender, atLeastOnce()).send(captor.capture());
		MimeMessage message = captor.getValue();
		assertEquals("[테스트] 로그인 코드", message.getSubject());
		assertEquals(USER_ID + "@varsql.test", message.getAllRecipients()[0].toString());
		String body = String.valueOf(message.getContent());
		Matcher matcher = Pattern.compile("인증 코드는 (\\d{6}) 입니다. 5분 안에 입력하세요.").matcher(body);
		assertTrue(matcher.find(), "mail body : " + body);
		String code = matcher.group(1);
		assertFalse(sent.toString().contains(code), "코드가 응답에 있다");

		// 60초 안에는 다시 보내지 않는다
		assertEquals("RATE_LIMIT", login(session, USER_ID, PW, "send", null).at("/body/item/otpStatus").asText());

		JsonNode done = login(session, USER_ID, PW, "email", code);
		assertEquals(USER_ID, done.at("/body/item/uid").asText(), "email login : " + done);
		// 소유 확인한 주소가 남는다
		entityManager.flush();
		entityManager.clear();
		JsonNode detail = json(mockMvc.perform(get("/api/manager/users/" + viewid + "/otp").session(manager)).andReturn());
		assertEquals(USER_ID + "@varsql.test", detail.at("/body/item/verifiedEmail").asText(), "detail : " + detail);

		assertSuccess(json(mockMvc.perform(delete("/api/admin/content-templates/" + LoginOtpService.OTP_EMAIL_TEMPLATE_ID).session(admin).with(csrf())).andReturn()));
	}

	@Test
	void mailFailureIsReported() throws Exception {
		MockHttpSession manager = sessionOf(MANAGER_ID);
		String viewid = userInfoRepository.findByUid(USER_ID).getViewid();
		assertSuccess(json(mockMvc.perform(policy(manager, viewid, "Y", "N", "Y")).andReturn()));
		entityManager.flush();
		entityManager.clear();
		doThrow(new MailSendException("smtp down")).when(mailSender).send(any(MimeMessage.class));

		otp(true);
		MockHttpSession session = new MockHttpSession();
		login(session, USER_ID, PW, null, null);
		JsonNode failed = login(session, USER_ID, PW, "send", null);
		assertEquals("SEND_FAILED", failed.at("/body/item/otpStatus").asText(), "failed : " + failed);
		assertFalse(failed.toString().contains("smtp down"));
	}

	@Test
	void totpMatchesRfc6238TestVector() {
		// RFC 6238 부록 B : 비밀키 "12345678901234567890"(ASCII), 59초 → 94287082 의 뒤 6자리
		String base32 = new org.apache.commons.codec.binary.Base32().encodeToString("12345678901234567890".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
		assertEquals("287082", LoginOtpService.totp(base32, 59 / 30));
		assertEquals("081804", LoginOtpService.totp(base32, 1111111109L / 30));
	}

	/** 전역 OTP 설정을 켜고 끈다 */
	private void otp(boolean enabled) {
		configProperties().setProperty(OTP_ENABLED, String.valueOf(enabled));
	}

	/** 설정 값(varsql.properties 를 읽은 것). 테스트 동안만 바꾸고 끝나면 지운다 */
	private java.util.Properties configProperties() {
		return (java.util.Properties) org.springframework.test.util.ReflectionTestUtils.getField(Configuration.getInstance(), "props");
	}

	/** 지금 시각에서 offset 구간 뒤의 인증 앱 코드 */
	private String code(String key, int offset) {
		return LoginOtpService.totp(key, Instant.now().getEpochSecond() / 30 + offset);
	}

	/** 허용 구간(앞뒤 한 구간)의 어느 코드와도 다른 6자리 */
	private String wrongCode(String key) {
		for (int i = 0; i < 1000; i++) {
			String candidate = String.format("%06d", i);
			if (!candidate.equals(code(key, -2)) && !candidate.equals(code(key, -1)) && !candidate.equals(code(key, 0))
					&& !candidate.equals(code(key, 1)) && !candidate.equals(code(key, 2))) return candidate;
		}
		throw new IllegalStateException();
	}

	private MockHttpServletRequestBuilder policy(MockHttpSession session, String viewid, String required, String totpAllowed, String emailAllowed) {
		return put("/api/manager/users/" + viewid + "/otp").session(session).with(csrf())
				.param("required", required).param("totpAllowed", totpAllowed).param("emailAllowed", emailAllowed);
	}

	private MockHttpServletRequestBuilder template(MockHttpServletRequestBuilder builder, MockHttpSession session, String templateId, String content) {
		return builder.session(session).with(csrf())
				.param("templateId", templateId).param("templateName", "로그인 OTP 메일").param("templateType", "TEXT")
				.param("sendSubject", "[테스트] 로그인 코드").param("templateCont", content).param("useYn", "Y");
	}

	private MockHttpServletRequestBuilder loginRequest(MockHttpSession session, String uid, String password, String action, String code) {
		MockHttpServletRequestBuilder builder = post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.session(session)
				.param("vsql_login_id", uid)
				.param("vsql_login_password", password)
				.with(csrf());
		if (action != null) builder.param("otpAction", action);
		if (code != null) builder.param("otpCode", code);
		return builder;
	}

	private JsonNode login(MockHttpSession session, String uid, String password, String action, String code) throws Exception {
		return json(mockMvc.perform(loginRequest(session, uid, password, action, code)).andReturn());
	}

	/** OTP 가 꺼진 상태에서 로그인한 세션 */
	private MockHttpSession sessionOf(String uid) throws Exception {
		MvcResult mvcResult = mockMvc.perform(loginRequest(new MockHttpSession(), uid, PW, null, null)).andReturn();
		JsonNode result = json(mvcResult);
		assertEquals(uid, result.at("/body/item/uid").asText(), "login : " + result);
		// 로그인에 성공하면 세션이 새로 만들어진다
		MockHttpSession session = (MockHttpSession) mvcResult.getRequest().getSession(false);
		assertNotNull(session);
		return session;
	}

	private void saveUser(String uid, String role) {
		UserEntity user = UserEntity.builder()
				.uid(uid)
				.upw(PW)
				.uname(uid)
				.uemail(uid + "@varsql.test")
				.userRole(role)
				.acceptYn(true)
				.blockYn(false)
				.build();
		setRegUpdId(user);
		userInfoRepository.save(user);
	}

	private void assertSuccess(JsonNode result) {
		assertEquals(ResultStatusCode.SUCCESS.getCode(), result.at("/header/resultCode").asInt(), "response : " + result);
	}

	private JsonNode json(MvcResult mvcResult) throws Exception {
		String content = mvcResult.getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
		assertFalse(content.isEmpty(), "empty response status : " + mvcResult.getResponse().getStatus());
		return objectMapper.readTree(content);
	}
}
