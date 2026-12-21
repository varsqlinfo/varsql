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

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.crypto.PasswordCryptionFactory;
import com.varsql.test.BaseTestCase;
import com.varsql.web.VarsqlApplication;
import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.ai.AiModelRepository;
import com.varsql.web.repository.ai.AiProviderRepository;
import com.varsql.web.repository.user.UserInfoRepository;

/**
 * AI 설정(Provider / Model) 관리 REST API 통합 테스트.
 * 테스트 데이터는 트랜잭션 롤백으로 지운다.
 */
@SpringBootTest(classes = VarsqlApplication.class)
@AutoConfigureMockMvc
@Transactional
class AiMgmtApiTest extends BaseTestCase {

	private static final String PW = "Api-test-1234";
	private static final String ADMIN_ID = "aiadmin";
	private static final String USER_ID = "aiuser";
	private static final String API_KEY = "sk-test-key-not-real";

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private MockMvc mockMvc;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	private UserInfoRepository userInfoRepository;

	@Autowired
	private AiProviderRepository aiProviderRepository;

	@Autowired
	private AiModelRepository aiModelRepository;

	@BeforeEach
	void setUpUsers() {
		saveUser(ADMIN_ID, "ADMIN");
		saveUser(USER_ID, "USER");
		entityManager.flush();
		entityManager.clear();
	}

	@Test
	void aiApiRequiresAdmin() throws Exception {
		JsonNode byUser = json(mockMvc.perform(get("/api/admin/ai/providers").session(login(USER_ID))).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "user → ai api : " + byUser);

		assertSuccess(json(mockMvc.perform(get("/api/admin/ai/providers").session(login(ADMIN_ID))).andReturn()));
	}

	@Test
	void providerApiKeyIsEncryptedAndNeverReturned() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);

		JsonNode created = save(admin, provider("test-openai", "Test OpenAI").param("apiKey", API_KEY).param("apiBaseUrl", "https://api.example.test/v1"));
		assertSuccess(created);
		String providerId = created.at("/body/item/providerId").asText();
		assertFalse(providerId.isEmpty(), "provider id : " + created);
		assertTrue(created.at("/body/item/apiKeySaved").asBoolean());
		assertFalse(created.toString().contains(API_KEY), "api key in response : " + created);
		assertTrue(created.at("/body/item/sortOrder").asInt() >= 1, "새 Provider 는 마지막 순서");

		// DB 에는 암호화한 값이 들어간다
		entityManager.flush();
		entityManager.clear();
		AiProviderEntity saved = aiProviderRepository.findById(providerId).orElseThrow();
		assertNotEquals(API_KEY, saved.getApiKey());
		assertEquals(API_KEY, PasswordCryptionFactory.getInstance().decrypt(saved.getApiKey()));

		// 목록 / 상세에도 키는 없다
		JsonNode list = json(mockMvc.perform(get("/api/admin/ai/providers").session(admin).param("searchValue", "test-openai")).andReturn());
		assertSuccess(list);
		assertEquals(1, list.at("/body/list").size(), "list : " + list);
		assertFalse(list.toString().contains(API_KEY));
		assertFalse(list.at("/body/list/0").has("apiKey"));
		JsonNode detail = json(mockMvc.perform(get("/api/admin/ai/providers/" + providerId).session(admin)).andReturn());
		assertSuccess(detail);
		assertFalse(detail.at("/body/item").has("apiKey"));

		// 수정 : apiKeyChange 가 아니면 키를 그대로 둔다
		assertSuccess(save(admin, provider("test-openai", "Renamed").param("providerId", providerId).param("apiKey", "ignored")));
		entityManager.flush();
		entityManager.clear();
		saved = aiProviderRepository.findById(providerId).orElseThrow();
		assertEquals("Renamed", saved.getProviderName());
		assertEquals(API_KEY, PasswordCryptionFactory.getInstance().decrypt(saved.getApiKey()));
		assertEquals(created.at("/body/item/sortOrder").asInt(), saved.getSortOrder(), "정렬순서를 안 보내면 그대로");

		// 수정 : apiKeyChange + 빈 값이면 지운다
		JsonNode cleared = save(admin, provider("test-openai", "Renamed").param("providerId", providerId).param("apiKeyChange", "true").param("apiKey", ""));
		assertSuccess(cleared);
		assertFalse(cleared.at("/body/item/apiKeySaved").asBoolean());
	}

	@Test
	void providerCodeIsValidatedAndUnique() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		assertSuccess(save(admin, provider("dup-code", "A")));

		JsonNode duplicate = save(admin, provider("dup-code", "B"));
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), duplicate.at("/header/resultCode").asInt(), "duplicate : " + duplicate);

		JsonNode invalid = save(admin, provider("bad code!", "C"));
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalid.at("/header/resultCode").asInt(), "invalid : " + invalid);
		assertEquals("providerCode", invalid.at("/body/item").asText());

		JsonNode noName = save(admin, provider("no-name", ""));
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), noName.at("/header/resultCode").asInt(), "no name : " + noName);

		JsonNode notFound = save(admin, provider("x-code", "X").param("providerId", "no-such-provider"));
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), notFound.at("/header/resultCode").asInt(), "not found : " + notFound);
	}

	@Test
	void modelRulesAndProviderDelete() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		String providerId = save(admin, provider("model-test", "Model Test")).at("/body/item/providerId").asText();
		String otherProviderId = save(admin, provider("model-other", "Other")).at("/body/item/providerId").asText();

		// 없는 Provider
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), saveModel(admin, model("no-such-provider", "m-1", "M1")).at("/header/resultCode").asInt());

		JsonNode first = saveModel(admin, model(providerId, "m-1", "M1").param("defaultYn", "true").param("modelOptions", "{\"temperature\":0.2}"));
		assertSuccess(first);
		String firstId = first.at("/body/item/modelId").asText();
		assertEquals("Model Test", first.at("/body/item/providerName").asText());
		assertEquals("{\"temperature\":0.2}", first.at("/body/item/modelOptions").asText());

		// 같은 Provider 에서 코드 중복은 거부, 다른 Provider 는 허용
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), saveModel(admin, model(providerId, "m-1", "dup")).at("/header/resultCode").asInt());
		assertSuccess(saveModel(admin, model(otherProviderId, "m-1", "other")));

		// 기본 모델은 사용 안 함으로 둘 수 없다 / 옵션은 JSON 객체 / 코드에 공백 불가
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(),
				saveModel(admin, model(providerId, "m-x", "X").param("defaultYn", "true").param("enabledYn", "false")).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(),
				saveModel(admin, model(providerId, "m-y", "Y").param("modelOptions", "[1,2]")).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(),
				saveModel(admin, model(providerId, "m z", "Z")).at("/header/resultCode").asInt());

		// 두 번째 모델을 기본으로 하면 첫 번째는 풀린다. 옵션을 비우면 {}
		JsonNode second = saveModel(admin, model(providerId, "m-2", "M2").param("defaultYn", "true"));
		assertSuccess(second);
		assertEquals("{}", second.at("/body/item/modelOptions").asText());
		assertTrue(second.at("/body/item/sortOrder").asInt() > first.at("/body/item/sortOrder").asInt());
		entityManager.flush();
		entityManager.clear();
		assertFalse(aiModelRepository.findById(firstId).orElseThrow().isDefaultYn());
		assertTrue(aiModelRepository.findById(second.at("/body/item/modelId").asText()).orElseThrow().isDefaultYn());

		// 수정할 때 Provider 는 바뀌지 않는다
		JsonNode moved = saveModel(admin, model(otherProviderId, "m-1b", "M1b").param("modelId", firstId));
		assertSuccess(moved);
		assertEquals(providerId, moved.at("/body/item/providerId").asText());

		// 목록 : Provider 조건
		JsonNode list = json(mockMvc.perform(get("/api/admin/ai/models").session(admin).param("providerId", providerId)).andReturn());
		assertSuccess(list);
		assertEquals(2, list.at("/body/list").size(), "list : " + list);

		// 모델이 남은 Provider 는 지울 수 없다
		JsonNode blocked = json(mockMvc.perform(delete("/api/admin/ai/providers/" + providerId).session(admin).with(csrf())).andReturn());
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), blocked.at("/header/resultCode").asInt(), "blocked : " + blocked);

		for (JsonNode item : list.at("/body/list")) {
			assertSuccess(json(mockMvc.perform(delete("/api/admin/ai/models/" + item.path("modelId").asText()).session(admin).with(csrf())).andReturn()));
		}
		assertSuccess(json(mockMvc.perform(delete("/api/admin/ai/providers/" + providerId).session(admin).with(csrf())).andReturn()));
		entityManager.flush();
		assertFalse(aiProviderRepository.existsById(providerId));
	}

	private MockHttpServletRequestBuilder provider(String code, String name) {
		return post("/api/admin/ai/providers").param("providerCode", code).param("providerName", name);
	}

	private MockHttpServletRequestBuilder model(String providerId, String code, String name) {
		return post("/api/admin/ai/models").param("providerId", providerId).param("modelCode", code).param("modelName", name);
	}

	private JsonNode save(MockHttpSession session, MockHttpServletRequestBuilder request) throws Exception {
		return json(mockMvc.perform(request.session(session).with(csrf())).andReturn());
	}

	private JsonNode saveModel(MockHttpSession session, MockHttpServletRequestBuilder request) throws Exception {
		return save(session, request);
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

	private MockHttpSession login(String uid) throws Exception {
		MvcResult mvcResult = mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", uid)
				.param("vsql_login_password", PW)
				.with(csrf())).andReturn();
		assertSuccess(json(mvcResult));
		MockHttpSession session = (MockHttpSession) mvcResult.getRequest().getSession(false);
		assertNotNull(session);
		return session;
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
