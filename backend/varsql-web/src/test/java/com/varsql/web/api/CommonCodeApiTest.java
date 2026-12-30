package com.varsql.web.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.ArrayList;
import java.util.List;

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
import com.varsql.test.BaseTestCase;
import com.varsql.web.VarsqlApplication;
import com.varsql.web.model.entity.code.CommonCodeEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.code.CommonCodeRepository;
import com.varsql.web.repository.user.UserInfoRepository;

/**
 * 공통코드 관리 REST API 통합 테스트.
 * 테스트 데이터는 트랜잭션 롤백으로 지운다.
 */
@SpringBootTest(classes = VarsqlApplication.class)
@AutoConfigureMockMvc
@Transactional
class CommonCodeApiTest extends BaseTestCase {

	private static final String PW = "Api-test-1234";
	private static final String ADMIN_ID = "codeadmin";
	private static final String USER_ID = "codeuser";

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private MockMvc mockMvc;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	private UserInfoRepository userInfoRepository;

	@Autowired
	private CommonCodeRepository commonCodeRepository;

	@BeforeEach
	void setUpUsers() {
		saveUser(ADMIN_ID, "ADMIN");
		saveUser(USER_ID, "USER");
		entityManager.flush();
		entityManager.clear();
	}

	@Test
	void codeApiRequiresAdmin() throws Exception {
		JsonNode byUser = json(mockMvc.perform(get("/api/admin/codes").session(login(USER_ID))).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "user → code api : " + byUser);

		assertSuccess(json(mockMvc.perform(get("/api/admin/codes").session(login(ADMIN_ID))).andReturn()));
	}

	@Test
	void createUpdateDeleteWithChildren() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);

		// 최상위 코드 : 상위 코드를 비우면 ROOT
		JsonNode group = save(admin, code(post("/api/admin/codes"), null, "T_GRP", "t.grp").param("codeName", "테스트 그룹"));
		assertSuccess(group);
		String groupId = group.at("/body/item/codeId").asText();
		assertEquals(32, groupId.length(), "code id : " + group);
		assertEquals(CommonCodeEntity.ROOT_ID, group.at("/body/item/grpCodeId").asText());
		assertEquals("Y", group.at("/body/item/useYn").asText());
		assertEquals("N", group.at("/body/item/systemYn").asText());

		// 없는 상위 코드, 빈 값
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), save(admin, code(post("/api/admin/codes"), "no-such-code", "A", "t.a")).at("/header/resultCode").asInt());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), save(admin, code(post("/api/admin/codes"), groupId, "", "t.empty")).at("/header/resultCode").asInt());

		// 하위 코드 : 순서는 뒤에 붙는다
		JsonNode first = save(admin, code(post("/api/admin/codes"), groupId, "A", "t.a"));
		JsonNode second = save(admin, code(post("/api/admin/codes"), groupId, "B", "t.b"));
		assertSuccess(first);
		assertSuccess(second);
		assertEquals(1, first.at("/body/item/sortOrder").asInt());
		assertEquals(2, second.at("/body/item/sortOrder").asInt());
		String firstId = first.at("/body/item/codeId").asText();
		String secondId = second.at("/body/item/codeId").asText();

		// 코드 식별명은 전체에서, 코드는 같은 상위 코드 안에서 겹치지 않는다
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), save(admin, code(post("/api/admin/codes"), null, "OTHER", "t.a")).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), save(admin, code(post("/api/admin/codes"), groupId, "A", "t.a2")).at("/header/resultCode").asInt());
		// 다른 상위 코드에서는 같은 코드를 쓸 수 있다
		assertSuccess(save(admin, code(post("/api/admin/codes"), firstId, "A", "t.a.a")));

		// 수정 : 자기 자신과는 겹치지 않는다. 상위 코드와 순서는 그대로
		JsonNode updated = save(admin, code(put("/api/admin/codes/" + secondId), null, "B2", "t.b").param("codeName", "둘째").param("useYn", "N").param("dataLong1", "long"));
		assertSuccess(updated);
		assertEquals("B2", updated.at("/body/item/code").asText());
		assertEquals("N", updated.at("/body/item/useYn").asText());
		assertEquals(groupId, updated.at("/body/item/grpCodeId").asText());
		assertEquals(2, updated.at("/body/item/sortOrder").asInt());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), save(admin, code(put("/api/admin/codes/" + secondId), null, "A", "t.b")).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), save(admin, code(put("/api/admin/codes/no-such-code"), null, "X", "t.x")).at("/header/resultCode").asInt());

		// 코드 식별명을 비우면 CODE_ID 가 들어간다(등록, 수정)
		JsonNode noKey = save(admin, post("/api/admin/codes").param("grpCodeId", groupId).param("code", "NOKEY"));
		assertSuccess(noKey);
		String noKeyId = noKey.at("/body/item/codeId").asText();
		assertEquals(noKeyId, noKey.at("/body/item/codeKey").asText(), "blank key : " + noKey);
		entityManager.flush();
		entityManager.clear();
		assertEquals(noKeyId, commonCodeRepository.findById(noKeyId).orElseThrow().getCodeKey());
		assertEquals("t.nokey", save(admin, code(put("/api/admin/codes/" + noKeyId), null, "NOKEY", "t.nokey")).at("/body/item/codeKey").asText());
		assertEquals(noKeyId, save(admin, put("/api/admin/codes/" + noKeyId).param("code", "NOKEY").param("codeKey", " ")).at("/body/item/codeKey").asText());
		assertSuccess(json(mockMvc.perform(delete("/api/admin/codes/" + noKeyId).session(admin).with(csrf())).andReturn()));

		// 하위 코드가 있으면 지우지 않는다
		JsonNode blocked = json(mockMvc.perform(delete("/api/admin/codes/" + groupId).session(admin).with(csrf())).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), blocked.at("/header/resultCode").asInt(), "delete with children : " + blocked);
		assertSuccess(json(mockMvc.perform(delete("/api/admin/codes/" + secondId).session(admin).with(csrf())).andReturn()));
		entityManager.flush();
		entityManager.clear();
		assertFalse(commonCodeRepository.existsById(secondId));

		// 시스템이 등록한 코드는 지우지 않는다
		CommonCodeEntity system = commonCodeRepository.findById(firstId).orElseThrow();
		system.setSystemYn(true);
		commonCodeRepository.saveAndFlush(system);
		JsonNode systemDelete = json(mockMvc.perform(delete("/api/admin/codes/" + firstId).session(admin).with(csrf())).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), systemDelete.at("/header/resultCode").asInt(), "delete system code : " + systemDelete);
	}

	@Test
	void orderChangesSortOrderInsideParent() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		String groupId = save(admin, code(post("/api/admin/codes"), null, "O_GRP", "o.grp")).at("/body/item/codeId").asText();
		List<String> ids = new ArrayList<>();
		for (String name : List.of("A", "B", "C")) {
			ids.add(save(admin, code(post("/api/admin/codes"), groupId, name, "o." + name)).at("/body/item/codeId").asText());
		}

		// C, A, B 순서로
		JsonNode ordered = save(admin, post("/api/admin/codes/order").param("grpCodeId", groupId).param("codeIds", String.join(",", ids.get(2), ids.get(0), ids.get(1))));
		assertSuccess(ordered);
		assertEquals(3, ordered.at("/body/item").asInt(), "changed : " + ordered);
		entityManager.flush();
		entityManager.clear();

		List<String> codes = commonCodeRepository.findAllByGrpCodeIdOrderBySortOrderAscCodeAsc(groupId).stream().map(CommonCodeEntity::getCode).toList();
		assertEquals(List.of("C", "A", "B"), codes);

		// 빠지거나 겹치거나 다른 상위 코드의 코드가 섞이면 바꾸지 않는다
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), save(admin, post("/api/admin/codes/order").param("grpCodeId", groupId).param("codeIds", String.join(",", ids.get(0), ids.get(1)))).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), save(admin, post("/api/admin/codes/order").param("grpCodeId", groupId).param("codeIds", String.join(",", ids.get(0), ids.get(0), ids.get(1)))).at("/header/resultCode").asInt());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), save(admin, post("/api/admin/codes/order").param("grpCodeId", groupId).param("codeIds", String.join(",", ids.get(0), ids.get(1), groupId))).at("/header/resultCode").asInt());

		// 목록은 상위 코드, 순서 순
		JsonNode list = json(mockMvc.perform(get("/api/admin/codes").session(admin)).andReturn());
		List<String> listed = new ArrayList<>();
		list.at("/body/list").forEach(item -> {
			if (groupId.equals(item.path("grpCodeId").asText())) listed.add(item.path("code").asText());
		});
		assertEquals(List.of("C", "A", "B"), listed, "list : " + list);
	}

	private MockHttpServletRequestBuilder code(MockHttpServletRequestBuilder request, String grpCodeId, String code, String codeKey) {
		if (grpCodeId != null) request.param("grpCodeId", grpCodeId);
		return request.param("code", code).param("codeKey", codeKey);
	}

	private JsonNode save(MockHttpSession session, MockHttpServletRequestBuilder request) throws Exception {
		return json(mockMvc.perform(request.session(session).with(csrf())).andReturn());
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
