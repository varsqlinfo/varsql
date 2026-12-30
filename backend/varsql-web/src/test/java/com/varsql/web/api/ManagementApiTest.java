package com.varsql.web.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.io.File;
import java.util.List;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.configuration.Configuration;
import com.varsql.test.BaseTestCase;
import com.varsql.test.TestDataFactory;
import com.varsql.web.VarsqlApplication;
import com.varsql.web.model.entity.code.CommonCodeEntity;
import com.varsql.web.repository.code.CommonCodeRepository;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.DBManagerEntity;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.model.entity.task.TaskSqlEntity;
import com.varsql.web.model.entity.task.TaskTransferEntity;
import com.varsql.web.model.entity.db.DBTypeDriverProviderEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.db.DBConnectionViewEntityRepository;
import com.varsql.web.repository.db.DBManagerEntityRepository;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.repository.task.TaskSqlRepository;
import com.varsql.web.repository.task.TaskTransferRepository;
import com.varsql.web.repository.db.DBTypeDriverProviderRepository;
import com.varsql.web.repository.user.UserInfoRepository;

/**
 * 사용자 / 관리자 / 가입 / 게시판 REST API 통합 테스트(권한, 본인 확인, 입력 검증).
 *
 * <p>대상 DB 에 접속하지 않는 API 만 확인하므로 접속 정보는 메타 데이터로만 등록한다.
 * 테스트 데이터는 트랜잭션 롤백으로 지운다.
 */
@SpringBootTest(classes = VarsqlApplication.class)
@AutoConfigureMockMvc
@Transactional
class ManagementApiTest extends BaseTestCase {

	private static final String PW = "Api-test-1234";
	private static final String ADMIN_ID = "mgmtadmin";
	private static final String USER_A = "mgmtusera";
	private static final String USER_B = "mgmtuserb";
	private static final String DB_1 = "mgmt-db-1";
	private static final String DB_2 = "mgmt-db-2";
	private static final String MANAGER_ID = "mgmtmanager";

	/** DB 이름 → vconnid */
	private final java.util.Map<String, String> vconnids = new java.util.HashMap<>();

	private final ObjectMapper objectMapper = new ObjectMapper();

	@Autowired
	private MockMvc mockMvc;

	@Autowired
	private CommonCodeRepository commonCodeRepository;

	@PersistenceContext
	private EntityManager entityManager;

	@Autowired
	private UserInfoRepository userInfoRepository;

	@Autowired
	private DBConnectionEntityRepository dbConnectionEntityRepository;

	@Autowired
	private DBTypeDriverProviderRepository dbTypeDriverProviderRepository;

	@Autowired
	private DBManagerEntityRepository dbManagerEntityRepository;

	@Autowired
	private TaskSqlRepository taskSqlRepository;

	@Autowired
	private TaskTransferRepository taskTransferRepository;

	@Autowired
	private JobEntityRepository jobEntityRepository;

	@Autowired
	private DBConnectionViewEntityRepository dbConnectionViewEntityRepository;

	@BeforeEach
	void setUpMetaData() {
		saveUser(ADMIN_ID, "ADMIN");
		saveUser(USER_A, "USER");
		saveUser(USER_B, "USER");

		DBTypeDriverProviderEntity provider = DBTypeDriverProviderEntity.builder()
				.driverId("004")
				.providerName("mgmt-test-h2")
				.dbType("H2")
				.directYn("N")
				.driverClass("org.h2.Driver")
				.pathType("path")
				.driverPath(new File("build/tmp/not-used.jar").getAbsolutePath())
				.validationQuery("select 1")
				.build();
		setRegUpdId(provider);
		provider = dbTypeDriverProviderRepository.save(provider);

		for (String name : new String[] { DB_1, DB_2 }) {
			DBConnectionEntity conn = TestDataFactory.connectionBuilder(provider)
					.vname(name)
					.vurl("jdbc:h2:mem:" + name)
					.vid("sa")
					.vpw("")
					.build();
			setRegUpdId(conn);
			vconnids.put(name, dbConnectionEntityRepository.save(conn).getVconnid());
		}

		// 비밀번호 암호화는 DB 에 쓸 때 적용된다. 반영 후 영속성 컨텍스트를 비운다(SqlWorkspaceApiTest 참고)
		entityManager.flush();
		entityManager.clear();
	}

	@Test
	void qnaCanBeChangedOnlyByWriter() throws Exception {
		MockHttpSession userA = login(USER_A);
		MockHttpSession userB = login(USER_B);

		assertSuccess(json(mockMvc.perform(post("/api/user/qna").session(userA).with(csrf())
				.param("title", "qna title").param("question", "question")
				.param("answer", "답변을 직접 넣을 수 없다")).andReturn()));

		JsonNode list = json(mockMvc.perform(get("/api/user/qna").session(userA)).andReturn());
		assertSuccess(list);
		JsonNode qna = findBy(list.at("/body/list"), "title", "qna title");
		String qnaid = qna.path("qnaid").asText();
		assertFalse(qnaid.isEmpty(), "qna : " + list);
		assertEquals("", qna.path("answer").asText(""), "등록 시 answer 는 무시한다");

		// 다른 사용자는 수정 / 삭제할 수 없다
		JsonNode otherUpdate = json(mockMvc.perform(put("/api/user/qna/" + qnaid).session(userB).with(csrf())
				.param("title", "changed").param("question", "changed")).andReturn());
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), otherUpdate.at("/header/resultCode").asInt(), "other update : " + otherUpdate);

		JsonNode otherDelete = json(mockMvc.perform(delete("/api/user/qna/" + qnaid).session(userB).with(csrf())).andReturn());
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), otherDelete.at("/header/resultCode").asInt(), "other delete : " + otherDelete);

		// 작성자는 수정 / 삭제할 수 있다
		assertSuccess(json(mockMvc.perform(put("/api/user/qna/" + qnaid).session(userA).with(csrf())
				.param("title", "qna title 2").param("question", "question 2")).andReturn()));
		assertSuccess(json(mockMvc.perform(delete("/api/user/qna/" + qnaid).session(userA).with(csrf())).andReturn()));

		// 없는 글
		JsonNode notFound = json(mockMvc.perform(delete("/api/user/qna/" + qnaid).session(userA).with(csrf())).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), notFound.at("/header/resultCode").asInt(), "deleted qna : " + notFound);
	}

	@Test
	void profileAndPasswordChange() throws Exception {
		MockHttpSession userA = login(USER_A);

		// 화면에 있는 모든 항목을 저장한다(이전 화면은 일부만 보내 나머지가 지워졌다)
		assertSuccess(json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("orgNm", "org").param("deptNm", "dept")
				.param("mobileNo", "010").param("telNo", "02").param("empNo", "E1")
				.param("lang", "ko").param("description", "desc")).andReturn()));
		JsonNode profile = json(mockMvc.perform(get("/api/user/profile").session(userA)).andReturn());
		assertSuccess(profile);
		assertEquals(USER_A, profile.at("/body/item/uid").asText());
		assertEquals("사용자A", profile.at("/body/item/uname").asText());
		assertEquals("org", profile.at("/body/item/orgNm").asText());
		assertEquals("dept", profile.at("/body/item/deptNm").asText());
		assertEquals("E1", profile.at("/body/item/empNo").asText());

		// 이름은 필수
		JsonNode noName = json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf()).param("uname", " ")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), noName.at("/header/resultCode").asInt(), "no name : " + noName);
		assertEquals("uname", noName.at("/body/item").asText());

		String newPw = "Changed-pw-5678";
		// 현재 비밀번호 없음
		JsonNode noCurr = json(mockMvc.perform(put("/api/user/password").session(userA).with(csrf())
				.param("upw", newPw).param("confirmUpw", newPw)).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), noCurr.at("/header/resultCode").asInt(), "no current : " + noCurr);
		assertEquals("currPw", noCurr.at("/body/item").asText());

		// 확인 값 불일치
		JsonNode mismatch = json(mockMvc.perform(put("/api/user/password").session(userA).with(csrf())
				.param("currPw", PW).param("upw", newPw).param("confirmUpw", newPw + "x")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), mismatch.at("/header/resultCode").asInt(), "mismatch : " + mismatch);
		assertEquals("msg.valid.password.identical", mismatch.at("/header/messageCode").asText());
		assertEquals("confirmUpw", mismatch.at("/body/item").asText());

		// 현재 비밀번호 틀림
		JsonNode wrong = json(mockMvc.perform(put("/api/user/password").session(userA).with(csrf())
				.param("currPw", PW + "x").param("upw", newPw).param("confirmUpw", newPw)).andReturn());
		assertEquals(VarsqlAppCode.COMM_PASSWORD_NOT_VALID.getCode(), wrong.at("/header/resultCode").asInt(), "wrong current : " + wrong);

		assertSuccess(json(mockMvc.perform(put("/api/user/password").session(userA).with(csrf())
				.param("currPw", PW).param("upw", newPw).param("confirmUpw", newPw)).andReturn()));
		entityManager.flush();
		entityManager.clear();

		// 새 비밀번호로 로그인
		assertSuccess(json(mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", USER_A)
				.param("vsql_login_password", newPw)
				.with(csrf())).andReturn()));
	}

	@Test
	void notesAreVisibleToParticipantsOnly() throws Exception {
		MockHttpSession userA = login(USER_A);
		MockHttpSession userB = login(USER_B);
		MockHttpSession admin = login(ADMIN_ID);
		String viewidB = userInfoRepository.findByUid(USER_B).getViewid();

		assertSuccess(json(mockMvc.perform(post("/api/user/notes").session(userA).with(csrf())
				.param("noteTitle", "note title").param("noteCont", "note content").param("recvId", viewidB)).andReturn()));

		// 받는 사람은 있는 사용자만(이전에는 아무 값이나 저장됐다)
		for (String invalid : new String[] {"no-such-user", ";;"}) {
			JsonNode badRecv = json(mockMvc.perform(post("/api/user/notes").session(userA).with(csrf())
					.param("noteTitle", "x").param("noteCont", "x").param("recvId", invalid)).andReturn());
			assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badRecv.at("/header/resultCode").asInt(), invalid + " : " + badRecv);
			assertEquals("recvId", badRecv.at("/body/item").asText());
		}

		// 검색어 없이 보낸 / 받은 쪽지 목록(이전에는 보낸 쪽지가 '%null%' 로 검색됐다)
		JsonNode sent = json(mockMvc.perform(get("/api/user/notes").session(userA).param("viewMode", "send")).andReturn());
		assertSuccess(sent);
		JsonNode sentNote = findBy(sent.at("/body/list"), "noteTitle", "note title");
		String noteId = sentNote.path("noteId").asText();

		JsonNode recv = json(mockMvc.perform(get("/api/user/notes").session(userB).param("viewMode", "recv")).andReturn());
		assertSuccess(recv);
		// 상단 알림: 읽지 않은 쪽지
		JsonNode unread = json(mockMvc.perform(get("/api/user/notes/messages").session(userB).param("viewMode", "new")).andReturn());
		assertSuccess(unread);
		findBy(unread.at("/body/list"), "noteId", noteId);

		// 읽기 전에는 읽은 날짜가 없다(이전에는 현재 시간이 보였다)
		assertEquals("", findBy(recv.at("/body/list"), "noteId", noteId).path("viewDt").asText(""), "before view : " + recv);
		assertSuccess(json(mockMvc.perform(put("/api/user/notes/" + noteId + "/view").session(userB).with(csrf())).andReturn()));
		entityManager.flush();
		entityManager.clear();
		JsonNode unreadAfter = json(mockMvc.perform(get("/api/user/notes/messages").session(userB).param("viewMode", "new")).andReturn());
		for (JsonNode item : unreadAfter.at("/body/list")) {
			assertNotEquals(noteId, item.path("noteId").asText(), "읽은 쪽지는 새 쪽지가 아니다 : " + unreadAfter);
		}
		JsonNode viewed = json(mockMvc.perform(get("/api/user/notes").session(userB).param("viewMode", "recv")).andReturn());
		assertFalse(findBy(viewed.at("/body/list"), "noteId", noteId).path("viewDt").asText("").isEmpty(), "after view : " + viewed);

		// 받은 쪽지도 검색어를 쓴다
		JsonNode recvSearch = json(mockMvc.perform(get("/api/user/notes").session(userB).param("viewMode", "recv").param("searchValue", "없는 제목")).andReturn());
		assertSuccess(recvSearch);
		assertEquals(0, recvSearch.at("/body/list").size(), "recv search : " + recvSearch);

		// 답장
		assertSuccess(json(mockMvc.perform(post("/api/user/notes/resend").session(userB).with(csrf())
				.param("noteId", noteId).param("noteTitle", "note title").param("reNoteCont", "reply content").param("recvId", "resend")).andReturn()));

		// 답장은 원래 보낸 사람이 받는다
		JsonNode recvA = json(mockMvc.perform(get("/api/user/notes").session(userA).param("viewMode", "recv")).andReturn());
		assertSuccess(recvA);
		findBy(recvA.at("/body/list"), "noteTitle", "[re]note title");

		// 받지 않은 쪽지에는 답장할 수 없다
		JsonNode otherReply = json(mockMvc.perform(post("/api/user/notes/resend").session(admin).with(csrf())
				.param("noteId", noteId).param("noteTitle", "x").param("reNoteCont", "x").param("recvId", "resend")).andReturn());
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), otherReply.at("/header/resultCode").asInt(), "other reply : " + otherReply);

		// 보낸 사람 / 받은 사람은 답장 목록을 본다
		JsonNode replies = json(mockMvc.perform(get("/api/user/notes/" + noteId + "/replies").session(userA)).andReturn());
		assertSuccess(replies);
		findBy(replies.at("/body/list"), "noteCont", "reply content");
		assertSuccess(json(mockMvc.perform(get("/api/user/notes/" + noteId + "/replies").session(userB)).andReturn()));

		// 관계없는 사용자는 볼 수 없다
		JsonNode other = json(mockMvc.perform(get("/api/user/notes/" + noteId + "/replies").session(admin)).andReturn());
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), other.at("/header/resultCode").asInt(), "other : " + other);
	}

	@Test
	void recipientSearchReturnsMinimalFields() throws Exception {
		MockHttpSession userA = login(USER_A);

		// 검색어 없으면 빈 목록(사용자 전체를 내려주지 않는다)
		JsonNode blank = json(mockMvc.perform(get("/api/user/users").session(userA)).andReturn());
		assertSuccess(blank);
		assertEquals(0, blank.at("/body/list").size(), "blank : " + blank);

		JsonNode found = json(mockMvc.perform(get("/api/user/users").session(userA).param("searchValue", "mgmt")).andReturn());
		assertSuccess(found);
		JsonNode userB = findBy(found.at("/body/list"), "uid", USER_B);
		assertEquals(userInfoRepository.findByUid(USER_B).getViewid(), userB.path("viewid").asText());
		assertFalse(userB.has("uemail"), "이메일을 내려주지 않는다 : " + userB);
		assertFalse(userB.has("mobileNo"), "전화번호를 내려주지 않는다 : " + userB);
		// 관리자는 받는 사람 검색에 나오지 않는다(기존 규칙)
		for (JsonNode item : found.at("/body/list")) {
			assertNotEquals(ADMIN_ID, item.path("uid").asText(), "admin : " + found);
		}
	}

	@Test
	void adminApiRequiresAdmin() throws Exception {
		JsonNode byUser = json(mockMvc.perform(get("/api/admin/databases").session(login(USER_A))).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "user → admin api : " + byUser);

		JsonNode byUserManager = json(mockMvc.perform(get("/api/manager/users").session(login(USER_A))).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUserManager.at("/header/resultCode").asInt(), "user → manager api : " + byUserManager);

		MockHttpSession admin = login(ADMIN_ID);
		JsonNode dbList = json(mockMvc.perform(get("/api/admin/databases").session(admin).param("pageSize", "100")).andReturn());
		assertSuccess(dbList);
		assertNotNull(findBy(dbList.at("/body/list"), "vname", DB_1));

		assertSuccess(json(mockMvc.perform(get("/api/admin/db-types").session(admin)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/users").session(admin)).andReturn()));
	}

	@Test
	void joinApiIsForAnonymousOnly() throws Exception {
		String uid = "mgmtjoin";

		JsonNode before = json(mockMvc.perform(get("/api/join/id-check").param("uid", uid)).andReturn());
		assertSuccess(before);
		assertEquals(0, before.at("/body/item").asLong());

		// 입력 검증 실패
		JsonNode invalid = json(mockMvc.perform(post("/api/join").with(csrf()).param("uid", uid)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), invalid.at("/header/resultCode").asInt(), "invalid join : " + invalid);

		// 비밀번호 확인 불일치
		JsonNode mismatch = json(mockMvc.perform(post("/api/join").with(csrf())
				.param("uid", uid).param("uname", "join user").param("uemail", "mgmtjoin@varsql.test")
				.param("upw", PW).param("confirmUpw", PW + "x")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), mismatch.at("/header/resultCode").asInt(), "mismatch : " + mismatch);
		assertEquals("msg.valid.password.identical", mismatch.at("/header/messageCode").asText());
		assertEquals("confirmUpw", mismatch.at("/body/item").asText());

		assertSuccess(json(mockMvc.perform(post("/api/join").with(csrf())
				.param("uid", uid).param("uname", "join user").param("uemail", "mgmtjoin@varsql.test")
				.param("upw", PW).param("confirmUpw", PW)).andReturn()));

		JsonNode after = json(mockMvc.perform(get("/api/join/id-check").param("uid", uid)).andReturn());
		assertEquals(1, after.at("/body/item").asLong());

		// 같은 아이디 다시 가입
		JsonNode duplicate = json(mockMvc.perform(post("/api/join").with(csrf())
				.param("uid", uid).param("uname", "join user").param("uemail", "mgmtjoin2@varsql.test")
				.param("upw", PW).param("confirmUpw", PW)).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), duplicate.at("/header/resultCode").asInt(), "duplicate : " + duplicate);

		// 로그인 사용자는 가입 API 를 쓸 수 없다(anonymous)
		JsonNode loggedIn = json(mockMvc.perform(get("/api/join/id-check").param("uid", uid).session(login(USER_A))).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), loggedIn.at("/header/resultCode").asInt(), "logged in join : " + loggedIn);
	}

	@Test
	void passwordResetFollowsResetMode() throws Exception {
		JsonNode mode = json(mockMvc.perform(get("/api/auth/password/reset-mode")).andReturn());
		assertSuccess(mode);
		String resetMode = mode.at("/body/item").asText();
		assertEquals(Configuration.getInstance().getPasswordResetMode().name(), resetMode);

		// 메일 방식이 아니면 재설정 메일을 보내지 않는다
		if (!VarsqlConstants.PASSWORD_RESET_MODE.EMAIL.name().equals(resetMode)) {
			JsonNode mail = json(mockMvc.perform(post("/api/auth/password/reset-mail").with(csrf())
					.param("uid", USER_A).param("uemail", USER_A + "@varsql.test")).andReturn());
			assertEquals(ResultStatusCode.FORBIDDEN.getCode(), mail.at("/header/resultCode").asInt(), "reset mail : " + mail);
		}

		// 잘못된 토큰
		JsonNode token = json(mockMvc.perform(get("/api/auth/password/token-check").param("token", "no-such-token")).andReturn());
		assertSuccess(token);
		assertFalse(token.at("/body/item").asBoolean());
		JsonNode reset = json(mockMvc.perform(post("/api/auth/password/reset").with(csrf())
				.param("token", "no-such-token").param("upw", PW).param("confirmUpw", PW)).andReturn());
		assertEquals("token", reset.at("/body/item").asText());
	}

	/** React 화면처럼 X-Requested-With 를 보내도 GET 은 CSRF 토큰 없이 되고, 상태 변경은 토큰이 있어야 한다 */
	@Test
	void apiCsrfAppliesOnlyToStateChange() throws Exception {
		JsonNode mode = json(mockMvc.perform(get("/api/auth/password/reset-mode").header("X-Requested-With", "XMLHttpRequest")).andReturn());
		assertSuccess(mode);

		JsonNode idCheck = json(mockMvc.perform(get("/api/join/id-check").param("uid", "nobody").header("X-Requested-With", "XMLHttpRequest")).andReturn());
		assertSuccess(idCheck);

		JsonNode post = json(mockMvc.perform(post("/api/join").header("X-Requested-With", "XMLHttpRequest")
				.param("uid", "csrfjoin").param("uname", "csrf user").param("uemail", "csrfjoin@varsql.test")
				.param("upw", PW).param("confirmUpw", PW)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), post.at("/header/resultCode").asInt(), "csrf 없는 POST : " + post);
	}

	@Test
	void preferencesKeyIsValidated() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		String base = "/api/databases/" + findConuid(admin, DB_1) + "/preferences/";

		JsonNode valid = json(mockMvc.perform(get(base + "main.contextmenu.serviceobject").session(admin)).andReturn());
		assertSuccess(valid);

		JsonNode invalid = json(mockMvc.perform(get(base + "unknown.key").session(admin)).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalid.at("/header/resultCode").asInt(), "invalid key : " + invalid);

		JsonNode invalidSave = json(mockMvc.perform(put(base + "unknown.key").session(admin).with(csrf()).param("prefVal", "{}")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalidSave.at("/header/resultCode").asInt(), "invalid save : " + invalidSave);
	}

	@Test
	void boardArticleIsBoundToItsDatabase() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		String board1 = "/api/databases/" + findConuid(admin, DB_1) + "/board/articles";
		String board2 = "/api/databases/" + findConuid(admin, DB_2) + "/board/articles";

		assertSuccess(json(mockMvc.perform(multipart(board1).session(admin).with(csrf())
				.param("title", "board title").param("contents", "contents")).andReturn()));

		JsonNode list = json(mockMvc.perform(get(board1).session(admin)).andReturn());
		assertSuccess(list);
		long articleId = findBy(list.at("/body/list"), "title", "board title").path("articleId").asLong();

		assertSuccess(json(mockMvc.perform(get(board1 + "/" + articleId).session(admin)).andReturn()));

		// 다른 DB 게시판 경로로는 보거나 지울 수 없다
		JsonNode otherView = json(mockMvc.perform(get(board2 + "/" + articleId).session(admin)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), otherView.at("/header/resultCode").asInt(), "other board view : " + otherView);

		JsonNode otherDelete = json(mockMvc.perform(delete(board2 + "/" + articleId).session(admin).with(csrf())).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), otherDelete.at("/header/resultCode").asInt(), "other board delete : " + otherDelete);

		JsonNode otherComments = json(mockMvc.perform(get(board2 + "/" + articleId + "/comments").session(admin)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), otherComments.at("/header/resultCode").asInt(), "other board comments : " + otherComments);

		assertSuccess(json(mockMvc.perform(delete(board1 + "/" + articleId).session(admin).with(csrf())).andReturn()));
	}

	/** 글 카테고리 : 공통코드(codeKey articleCatg)의 사용 중인 하위 코드만 고를 수 있고, 목록을 카테고리로 조회한다 */
	@Test
	void boardArticleCategory() throws Exception {
		MockHttpSession admin = login(ADMIN_ID);
		String board = "/api/databases/" + findConuid(admin, DB_1) + "/board/articles";

		CommonCodeEntity root = commonCodeRepository.findByCodeKey("articleCatg");
		if (root == null) {
			root = commonCodeRepository.saveAndFlush(categoryCode(CommonCodeEntity.ROOT_ID, "articleCatg", "articleCatg", true));
		}
		String usedId = commonCodeRepository.saveAndFlush(categoryCode(root.getCodeId(), "t-used", "t.catg.used", true)).getCodeId();
		String otherId = commonCodeRepository.saveAndFlush(categoryCode(root.getCodeId(), "t-other", "t.catg.other", true)).getCodeId();
		String unusedId = commonCodeRepository.saveAndFlush(categoryCode(root.getCodeId(), "t-unused", "t.catg.unused", false)).getCodeId();

		// 사용 중인 하위 코드만 나온다
		JsonNode categories = json(mockMvc.perform(get(board + "/categories").session(admin)).andReturn());
		assertSuccess(categories);
		assertEquals("t-used", findBy(categories.at("/body/list"), "codeId", usedId).path("code").asText(), "categories : " + categories);
		assertFalse(hasItem(categories.at("/body/list"), "codeId", unusedId), "unused category : " + categories);

		assertSuccess(json(mockMvc.perform(multipart(board).session(admin).with(csrf())
				.param("title", "catg used").param("contents", "c").param("articleCatg", usedId)).andReturn()));
		assertSuccess(json(mockMvc.perform(multipart(board).session(admin).with(csrf())
				.param("title", "catg other").param("contents", "c").param("articleCatg", otherId)).andReturn()));
		assertSuccess(json(mockMvc.perform(multipart(board).session(admin).with(csrf())
				.param("title", "catg none").param("contents", "c").param("articleCatg", "")).andReturn()));

		// 고를 수 없는 값(사용 안 함, 없는 코드)으로는 저장하지 않는다
		for (String invalid : new String[] { unusedId, "no-such-code" }) {
			JsonNode rejected = json(mockMvc.perform(multipart(board).session(admin).with(csrf())
					.param("title", "catg invalid").param("contents", "c").param("articleCatg", invalid)).andReturn());
			assertNotEquals(ResultStatusCode.SUCCESS.getCode(), rejected.at("/header/resultCode").asInt(), "invalid category : " + rejected);
		}

		// 카테고리로 조회
		JsonNode all = json(mockMvc.perform(get(board).session(admin)).andReturn());
		assertEquals(usedId, findBy(all.at("/body/list"), "title", "catg used").path("articleCatg").asText());
		assertTrue(findBy(all.at("/body/list"), "title", "catg none").path("articleCatg").isNull(), "no category : " + all);
		assertFalse(hasItem(all.at("/body/list"), "title", "catg invalid"), "invalid saved : " + all);

		JsonNode filtered = json(mockMvc.perform(get(board).param("articleCatg", usedId).session(admin)).andReturn());
		assertSuccess(filtered);
		assertEquals(1, filtered.at("/body/list").size(), "filtered : " + filtered);
		assertEquals("catg used", filtered.at("/body/list/0/title").asText());

		// 고칠 때 카테고리를 바꾸거나 뺀다
		long articleId = filtered.at("/body/list/0/articleId").asLong();
		assertSuccess(json(mockMvc.perform(multipart(board + "/" + articleId).session(admin).with(csrf())
				.param("title", "catg used").param("contents", "c").param("articleCatg", otherId)).andReturn()));
		assertEquals(otherId, json(mockMvc.perform(get(board + "/" + articleId).session(admin)).andReturn()).at("/body/item/articleCatg").asText());
		assertEquals(2, json(mockMvc.perform(get(board).param("articleCatg", otherId).session(admin)).andReturn()).at("/body/list").size());
		assertSuccess(json(mockMvc.perform(multipart(board + "/" + articleId).session(admin).with(csrf())
				.param("title", "catg used").param("contents", "c").param("articleCatg", "")).andReturn()));
		assertTrue(json(mockMvc.perform(get(board + "/" + articleId).session(admin)).andReturn()).at("/body/item/articleCatg").isNull());
	}

	private boolean hasItem(JsonNode list, String field, String value) {
		for (JsonNode item : list) {
			if (value.equals(item.path(field).asText())) return true;
		}
		return false;
	}

	private CommonCodeEntity categoryCode(String grpCodeId, String code, String codeKey, boolean useYn) {
		CommonCodeEntity entity = new CommonCodeEntity();
		entity.setGrpCodeId(grpCodeId);
		entity.setCode(code);
		entity.setCodeName(code);
		entity.setCodeKey(codeKey);
		entity.setSortOrder(99);
		entity.setUseYn(useYn);
		return entity;
	}

	/**
	 * 매니저 API 는 그 매니저가 관리하는 DB(vconnid)만 받는다(ManagerDbAuthInterceptor).
	 * MANAGER_ID 는 DB_1 의 DB 매니저로만 지정한다. 관리자는 모든 DB 를 받는다.
	 */
	@Test
	void managerApiIsLimitedToManagedDatabases() throws Exception {
		saveUser(MANAGER_ID, "MANAGER");
		String db1 = vconnids.get(DB_1);
		String db2 = vconnids.get(DB_2);
		dbManagerEntityRepository.save(DBManagerEntity.builder().vconnid(db1).viewid(userInfoRepository.findByUid(MANAGER_ID).getViewid()).build());
		entityManager.flush();
		entityManager.clear();

		MockHttpSession manager = login(MANAGER_ID);
		String userAViewid = userInfoRepository.findByUid(USER_A).getViewid();

		// 화면의 DB 목록에는 관리하는 DB 만 나온다
		JsonNode databases = json(mockMvc.perform(get("/api/manager/common/databases").session(manager)).andReturn());
		assertSuccess(databases);
		findBy(databases.at("/body/list"), "vconnid", db1);
		for (JsonNode item : databases.at("/body/list")) {
			assertNotEquals(db2, item.path("vconnid").asText(), "managed list : " + databases);
		}

		// 관리하는 DB 는 그대로 처리한다
		// 삭제된 사용자의 SQL 이력도 로그에 보인다(사용자 정보 대신 사용자 키)
		java.sql.Timestamp now = new java.sql.Timestamp(System.currentTimeMillis());
		entityManager.persist(com.varsql.web.model.entity.sql.SqlHistoryEntity.builder().vconnid(db1).viewid("U_DELETED_USER")
				.startTime(now).endTime(now).logSql("select 1").build());
		entityManager.flush();
		entityManager.clear();
		JsonNode sqlLogs = json(mockMvc.perform(get("/api/manager/stats/logs").session(manager).param("vconnid", db1)).andReturn());
		assertSuccess(sqlLogs);
		assertEquals("U_DELETED_USER", findBy(sqlLogs.at("/body/list"), "logSql", "select 1").at("/regInfo/uid").asText(), "logs : " + sqlLogs);
		assertSuccess(json(mockMvc.perform(get("/api/manager/stats/date").session(manager)
				.param("vconnid", db1).param("s_date", "2026-12-01 00:00:00").param("e_date", "2026-12-20 23:59:59")).andReturn()));

		// 관리하지 않는 DB 는 거부한다(쿼리 / 폼 파라미터, 다른 이름의 파라미터, 쉼표 목록)
		assertForbidden(mockMvc.perform(get("/api/manager/stats/logs").session(manager).param("vconnid", db2)).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/stats/date").session(manager)
				.param("vconnid", db2).param("s_date", "2026-12-01 00:00:00").param("e_date", "2026-12-20 23:59:59")).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/stats/user-rank").session(manager)
				.param("vconnid", db2).param("s_date", "2026-12-01 00:00:00").param("e_date", "2026-12-20 23:59:59")).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/common/objects").session(manager)
				.param("vconnid", db2).param("objectType", "table").param("schema", "PUBLIC")).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/common/objects/metadata").session(manager)
				.param("vconnid", db2).param("objectType", "table").param("schema", "PUBLIC")).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/data-backups/schemas").session(manager).param("vconnid", db2)).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/data-backups/objects").session(manager).param("vconnid", db2).param("schema", "PUBLIC")).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/ddl-backups/objects").session(manager).param("vconnid", db2)).andReturn());
		assertForbidden(mockMvc.perform(get("/api/manager/diff/object-types").session(manager).param("vconnid", db2)).andReturn());
		assertForbidden(mockMvc.perform(put("/api/manager/users/" + userAViewid + "/db-block").session(manager).with(csrf())
				.param("vconnid", db2).param("mode", "add")).andReturn());
		assertForbidden(mockMvc.perform(post("/api/manager/tasks/sql").session(manager).with(csrf())
				.param("taskName", "task").param("vconnid", db2).param("sql", "select 1")).andReturn());
		assertForbidden(mockMvc.perform(post("/api/manager/tasks/data-migration").session(manager).with(csrf())
				.param("taskName", "task").param("sourceVconnid", db1).param("targetVconnid", db2)).andReturn());
		assertForbidden(mockMvc.perform(put("/api/manager/db-groups/no-group/databases").session(manager).with(csrf())
				.param("selectItem", db1 + "," + db2).param("mode", "add")).andReturn());
		// 같은 파라미터를 여러 번 보내 뒤쪽 값을 숨겨도 거부한다
		assertForbidden(mockMvc.perform(get("/api/manager/stats/logs").session(manager).param("vconnid", db1, db2)).andReturn());

		// DB 그룹 연결에서 관리하는 DB 만 고르면 검사를 통과한다(그룹이 없어 서비스 결과는 실패일 수 있다)
		JsonNode groupMapping = json(mockMvc.perform(put("/api/manager/db-groups/no-group/databases").session(manager).with(csrf())
				.param("selectItem", db1).param("mode", "add")).andReturn());
		assertNotEquals(ResultStatusCode.FORBIDDEN.getCode(), groupMapping.at("/header/resultCode").asInt(), "group mapping : " + groupMapping);

		// 관리자는 모든 DB 를 받는다
		MockHttpSession admin = login(ADMIN_ID);
		assertSuccess(json(mockMvc.perform(get("/api/manager/stats/logs").session(admin).param("vconnid", db2)).andReturn()));
	}

	/**
	 * 작업(task) / 스케줄(job) API 는 id 로 받으므로 그 작업의 DB 를 찾아 확인한다(ManagerDbAccessService).
	 * 목록도 관리 DB 의 작업 / 스케줄만 보여 준다. MANAGER_ID 는 DB_1 만 관리한다.
	 */
	@Test
	void managerTaskAndJobApiIsLimitedToManagedDatabases() throws Exception {
		saveUser(MANAGER_ID, "MANAGER");
		String db1 = vconnids.get(DB_1);
		String db2 = vconnids.get(DB_2);
		dbManagerEntityRepository.save(DBManagerEntity.builder().vconnid(db1).viewid(userInfoRepository.findByUid(MANAGER_ID).getViewid()).build());

		String ownSqlTask = saveSqlTask("own-sql-task", db1);
		String otherSqlTask = saveSqlTask("other-sql-task", db2);
		String ownTransferTask = saveTransferTask("own-transfer-task", db1, db1);
		String mixedTransferTask = saveTransferTask("mixed-transfer-task", db1, db2);
		String ownBackupJob = saveJob("own-backup-job", "DDL_BACKUP", db1, "{}");
		String otherBackupJob = saveJob("other-backup-job", "DDL_BACKUP", db2, "{}");
		String ownTaskJob = saveJob("own-task-job", "TASK_EXECUTE_JOB", null, taskJobData(ownSqlTask));
		String otherTaskJob = saveJob("other-task-job", "TASK_EXECUTE_JOB", null, taskJobData(ownSqlTask, otherSqlTask));
		entityManager.flush();
		entityManager.clear();

		MockHttpSession manager = login(MANAGER_ID);

		// 목록은 관리 DB 의 것만 나온다(이관은 source / target 모두 관리 DB)
		assertNames(get("/api/manager/tasks/sql"), manager, "taskName", List.of("own-sql-task"), List.of("other-sql-task"));
		assertNames(get("/api/manager/tasks/data-migration"), manager, "taskName", List.of("own-transfer-task"), List.of("mixed-transfer-task"));
		assertNames(get("/api/manager/task-jobs/tasks"), manager, "taskName", List.of("own-sql-task", "own-transfer-task"), List.of("other-sql-task", "mixed-transfer-task"));
		assertNames(get("/api/manager/ddl-backups"), manager, "jobName", List.of("own-backup-job"), List.of("other-backup-job"));

		// 관리 DB 의 작업 / 스케줄은 그대로 처리한다
		assertSuccess(json(mockMvc.perform(get("/api/manager/tasks/sql/" + ownSqlTask + "/history").session(manager)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/tasks/data-migration/" + ownTransferTask + "/history").session(manager)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/jobs/" + ownBackupJob).session(manager)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/jobs/" + ownTaskJob + "/history").session(manager)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/jobs/cron-preview").session(manager).param("expression", "0 0 1 * * ?")).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/tasks/data-migration/options").session(manager)).andReturn()));

		// 다른 DB 의 작업은 id 로도 다룰 수 없다
		String otherSql = "/api/manager/tasks/sql/" + otherSqlTask;
		String mixed = "/api/manager/tasks/data-migration/" + mixedTransferTask;
		assertForbidden(mockMvc.perform(get(otherSql + "/history").session(manager)).andReturn());
		assertForbidden(mockMvc.perform(post(otherSql + "/execute").session(manager).with(csrf())).andReturn());
		assertForbidden(mockMvc.perform(post(otherSql + "/copy").session(manager).with(csrf())).andReturn());
		assertForbidden(mockMvc.perform(delete(otherSql).session(manager).with(csrf())).andReturn());
		assertForbidden(mockMvc.perform(get(mixed + "/history").session(manager)).andReturn());
		assertForbidden(mockMvc.perform(post(mixed + "/execute").session(manager).with(csrf())).andReturn());
		assertForbidden(mockMvc.perform(delete(mixed).session(manager).with(csrf())).andReturn());
		// 수정 저장: 관리 DB 로 바꾸는 요청이어도 원래 작업이 다른 DB 면 거부한다
		assertForbidden(mockMvc.perform(post("/api/manager/tasks/sql").session(manager).with(csrf())
				.param("taskId", otherSqlTask).param("taskName", "taken").param("vconnid", db1).param("sql", "select 1")).andReturn());
		assertForbidden(mockMvc.perform(post("/api/manager/tasks/data-migration").session(manager).with(csrf())
				.param("taskId", mixedTransferTask).param("taskName", "taken").param("sourceVconnid", db1).param("targetVconnid", db1)).andReturn());

		// 다른 DB 의 스케줄(백업 DB, 묶인 작업 중 하나라도 다른 DB)
		for (String jobUid : List.of(otherBackupJob, otherTaskJob)) {
			assertForbidden(mockMvc.perform(get("/api/manager/jobs/" + jobUid).session(manager)).andReturn());
			assertForbidden(mockMvc.perform(get("/api/manager/jobs/" + jobUid + "/history").session(manager)).andReturn());
			assertForbidden(mockMvc.perform(post("/api/manager/jobs/" + jobUid + "/control").session(manager).with(csrf()).param("mode", "PAUSE")).andReturn());
			assertForbidden(mockMvc.perform(delete("/api/manager/jobs/" + jobUid).session(manager).with(csrf())).andReturn());
		}
		assertForbidden(mockMvc.perform(post("/api/manager/ddl-backups").session(manager).with(csrf())
				.param("jobUid", otherBackupJob).param("jobName", "taken").param("vconnid", db1)
				.param("cronExpression", "0 0 1 * * ?").param("jobData", "{}")).andReturn());

		// 작업 실행 스케줄 저장: vconnid("task")는 DB 로 보지 않고 묶은 작업을 확인한다
		JsonNode ownTaskJobSave = json(mockMvc.perform(post("/api/manager/task-jobs").session(manager).with(csrf())
				.param("jobName", "new-task-job").param("vconnid", "task")
				.param("cronExpression", "0 0 1 * * ?").param("jobData", taskJobData(ownSqlTask))).andReturn());
		assertNotEquals(ResultStatusCode.FORBIDDEN.getCode(), ownTaskJobSave.at("/header/resultCode").asInt(), "own task job save : " + ownTaskJobSave);
		assertForbidden(mockMvc.perform(post("/api/manager/task-jobs").session(manager).with(csrf())
				.param("jobName", "new-task-job").param("vconnid", "task")
				.param("cronExpression", "0 0 1 * * ?").param("jobData", taskJobData(otherSqlTask))).andReturn());
		assertForbidden(mockMvc.perform(post("/api/manager/task-jobs").session(manager).with(csrf())
				.param("jobUid", otherTaskJob).param("jobName", "taken").param("vconnid", "task")
				.param("cronExpression", "0 0 1 * * ?").param("jobData", taskJobData(ownSqlTask))).andReturn());

		// 관리자는 모두 본다
		MockHttpSession admin = login(ADMIN_ID);
		assertNames(get("/api/manager/tasks/sql"), admin, "taskName", List.of("own-sql-task", "other-sql-task"), List.of());
		assertSuccess(json(mockMvc.perform(get(otherSql + "/history").session(admin)).andReturn()));
		assertSuccess(json(mockMvc.perform(get("/api/manager/jobs/" + otherBackupJob).session(admin)).andReturn()));
	}

	private String saveSqlTask(String name, String vconnid) {
		TaskSqlEntity task = TaskSqlEntity.builder().taskName(name).useYn(true).vconnid(vconnid).sql("select 1").parameter("[]").build();
		setRegUpdId(task);
		return taskSqlRepository.save(task).getTaskId();
	}

	private String saveTransferTask(String name, String source, String target) {
		TaskTransferEntity task = TaskTransferEntity.builder().taskName(name).useYn(true).transferType("DB")
				.sourceVconnid(source).sourceConfig("{}").targetVconnid(target).targetConfig("{}").commitCount(100).build();
		setRegUpdId(task);
		return taskTransferRepository.save(task).getTaskId();
	}

	private String saveJob(String name, String group, String vconnid, String jobData) {
		JobEntity job = JobEntity.builder().jobUid(java.util.UUID.randomUUID().toString().replace("-", "")).jobName(name).jobGroup(group)
				.jobDBConnection(vconnid == null ? null : dbConnectionViewEntityRepository.findByVconnid(vconnid))
				.jobData(jobData).cronExpression("0 0 1 * * ?").build();
		setRegUpdId(job);
		return jobEntityRepository.save(job).getJobUid();
	}

	private String taskJobData(String... taskIds) throws Exception {
		List<java.util.Map<String, String>> tasks = new java.util.ArrayList<>();
		for (String taskId : taskIds) {
			tasks.add(java.util.Map.of("taskId", taskId));
		}
		return objectMapper.writeValueAsString(java.util.Map.of("continueOnError", false, "mappedTaskList", tasks));
	}

	/** 목록(body.list)의 field 값에 expected 는 모두 있고 unexpected 는 없는지 확인한다 */
	private void assertNames(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request, MockHttpSession session
			, String field, List<String> expected, List<String> unexpected) throws Exception {
		JsonNode result = json(mockMvc.perform(request.session(session).param("countPerPage", "100")).andReturn());
		assertSuccess(result);
		List<String> names = new java.util.ArrayList<>();
		for (JsonNode item : result.at("/body/list")) {
			names.add(item.path(field).asText());
		}
		for (String name : expected) {
			org.junit.jupiter.api.Assertions.assertTrue(names.contains(name), name + " in " + names);
		}
		for (String name : unexpected) {
			assertFalse(names.contains(name), name + " not in " + names);
		}
	}

	private void assertForbidden(MvcResult mvcResult) throws Exception {
		JsonNode result = json(mvcResult);
		assertEquals(ResultStatusCode.FORBIDDEN.getCode(), result.at("/header/resultCode").asInt(),
				mvcResult.getRequest().getRequestURI() + " : " + result);
	}

	/**
	 * 사용자 정보 수정 : 이름 · 메일 · 회사 · 부서 · 설명만 바뀐다. 자기보다 권한이 낮은 사용자만 고칠 수 있고,
	 * 다른 사용자가 쓰는 메일로는 바꿀 수 없다.
	 */
	@Test
	void managerEditsUserInfo() throws Exception {
		saveUser(MANAGER_ID, "MANAGER");
		entityManager.flush();
		entityManager.clear();
		String viewidA = userInfoRepository.findByUid(USER_A).getViewid();
		String adminViewid = userInfoRepository.findByUid(ADMIN_ID).getViewid();
		MockHttpSession manager = login(MANAGER_ID);

		JsonNode saved = json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), manager, " 새 이름 ", "new-a@varsql.test")).andReturn());
		assertSuccess(saved);
		assertEquals("새 이름", saved.at("/body/item/uname").asText(), "saved : " + saved);
		entityManager.flush();
		entityManager.clear();
		UserEntity changed = userInfoRepository.findByUid(USER_A);
		assertEquals("새 이름", changed.getUname());
		assertEquals("new-a@varsql.test", changed.getUemail());
		assertEquals("회사", changed.getOrgNm());
		assertEquals("부서", changed.getDeptNm());
		assertEquals("설명", changed.getDescription());
		// 아이디 · 권한 · 상태는 보내도 바뀌지 않는다
		assertEquals(USER_A, changed.getUid());
		assertEquals("USER", changed.getUserRole());
		assertTrue(changed.isAcceptYn());
		assertFalse(changed.isBlockYn());
		// 바뀐 뒤에도 같은 비밀번호로 로그인된다
		login(USER_A);

		// 자기 메일 그대로 저장은 된다. 다른 사용자의 메일은 안 된다
		assertSuccess(json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), manager, "새 이름", "new-a@varsql.test")).andReturn()));
		JsonNode duplicated = json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), manager, "새 이름", USER_B + "@varsql.test")).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), duplicated.at("/header/resultCode").asInt(), "duplicated : " + duplicated);
		assertEquals("uemail", duplicated.at("/body/item").asText(), "duplicated : " + duplicated);

		// 값 검사 : 이름 없음, 메일 형식
		JsonNode noName = json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), manager, " ", "new-a@varsql.test")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), noName.at("/header/resultCode").asInt(), "no name : " + noName);
		JsonNode badMail = json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), manager, "이름", "not-mail")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badMail.at("/header/resultCode").asInt(), "bad mail : " + badMail);

		// 매니저는 관리자를, 관리자는 자기 자신(같은 권한)을 고칠 수 없다. 일반 사용자는 이 API 를 쓸 수 없다
		assertForbidden(mockMvc.perform(userInfo(put("/api/manager/users/" + adminViewid), manager, "x", "x@varsql.test")).andReturn());
		assertForbidden(mockMvc.perform(userInfo(put("/api/manager/users/" + adminViewid), login(ADMIN_ID), "x", "x@varsql.test")).andReturn());
		JsonNode byUser = json(mockMvc.perform(userInfo(put("/api/manager/users/" + viewidA), login(USER_B), "x", "x@varsql.test")).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "by user : " + byUser);
		assertEquals(ADMIN_ID, userInfoRepository.findByUid(ADMIN_ID).getUname());

		// 없는 사용자
		JsonNode missing = json(mockMvc.perform(userInfo(put("/api/manager/users/no-such-user"), manager, "x", "x@varsql.test")).andReturn());
		assertEquals(ResultStatusCode.NOT_FOUND.getCode(), missing.at("/header/resultCode").asInt(), "missing : " + missing);
	}

	/** 매니저의 사용자 등록 : 승인된 USER 로 만들어지고 바로 로그인된다. 아이디 · 메일 중복과 값 검사는 가입과 같다 */
	@Test
	void managerCreatesUser() throws Exception {
		saveUser(MANAGER_ID, "MANAGER");
		entityManager.flush();
		entityManager.clear();
		MockHttpSession manager = login(MANAGER_ID);
		String uid = "mgmtcreated";

		JsonNode created = json(mockMvc.perform(newUser(manager, " " + uid + " ", uid + "@varsql.test", PW, PW)).andReturn());
		assertSuccess(created);
		assertEquals(uid, created.at("/body/item/uid").asText(), "created : " + created);
		entityManager.flush();
		entityManager.clear();
		UserEntity saved = userInfoRepository.findByUid(uid);
		assertNotNull(saved);
		assertEquals("USER", saved.getUserRole());
		assertTrue(saved.isAcceptYn());
		assertFalse(saved.isBlockYn());
		assertEquals("등록 사용자", saved.getUname());
		assertEquals("회사", saved.getOrgNm());
		assertNotEquals(PW, saved.getUpw(), "비밀번호는 암호화해 저장한다");
		// 입력한 비밀번호로 로그인된다
		MvcResult loginResult = mockMvc.perform(post("/login_check").header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", uid).param("vsql_login_password", PW).with(csrf())).andReturn();
		assertSuccess(json(loginResult));

		// 아이디 · 메일 중복
		JsonNode dupId = json(mockMvc.perform(newUser(manager, uid, "other-" + uid + "@varsql.test", PW, PW)).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), dupId.at("/header/resultCode").asInt(), "dup id : " + dupId);
		assertEquals("uid", dupId.at("/body/item").asText());
		JsonNode dupMail = json(mockMvc.perform(newUser(manager, uid + "2", USER_A + "@varsql.test", PW, PW)).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), dupMail.at("/header/resultCode").asInt(), "dup mail : " + dupMail);
		assertEquals("uemail", dupMail.at("/body/item").asText());

		// 값 검사 : 비밀번호 확인, 메일 형식
		JsonNode confirm = json(mockMvc.perform(newUser(manager, uid + "3", uid + "3@varsql.test", PW, PW + "x")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), confirm.at("/header/resultCode").asInt(), "confirm : " + confirm);
		assertEquals("confirmUpw", confirm.at("/body/item").asText());
		JsonNode badMail = json(mockMvc.perform(newUser(manager, uid + "4", "not-mail", PW, PW)).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badMail.at("/header/resultCode").asInt(), "bad mail : " + badMail);

		// 일반 사용자는 등록할 수 없다
		JsonNode byUser = json(mockMvc.perform(newUser(login(USER_A), uid + "5", uid + "5@varsql.test", PW, PW)).andReturn());
		assertNotEquals(ResultStatusCode.SUCCESS.getCode(), byUser.at("/header/resultCode").asInt(), "by user : " + byUser);
		assertNull(userInfoRepository.findByUid(uid + "5"));
	}

	private MockHttpServletRequestBuilder newUser(MockHttpSession session, String uid, String uemail, String upw, String confirmUpw) {
		return post("/api/manager/users").session(session).with(csrf())
				.param("uid", uid).param("uname", "등록 사용자").param("uemail", uemail).param("upw", upw).param("confirmUpw", confirmUpw)
				.param("orgNm", "회사").param("deptNm", "부서").param("description", "설명");
	}

	/** 내 정보의 이메일 수정 : 형식과 중복을 검사한다. 보내지 않으면 그대로다 */
	@Test
	void profileEmailChange() throws Exception {
		MockHttpSession userA = login(USER_A);
		String mine = USER_A + "@varsql.test";

		// 중복 확인 : 내 이메일은 세지 않는다
		assertEquals(0, json(mockMvc.perform(get("/api/user/profile/email-check").session(userA).param("uemail", mine)).andReturn()).at("/body/item").asInt());
		assertEquals(1, json(mockMvc.perform(get("/api/user/profile/email-check").session(userA).param("uemail", USER_B + "@varsql.test")).andReturn()).at("/body/item").asInt());
		assertEquals(0, json(mockMvc.perform(get("/api/user/profile/email-check").session(userA).param("uemail", "free@varsql.test")).andReturn()).at("/body/item").asInt());

		// 이메일을 보내지 않으면 바뀌지 않는다
		assertSuccess(json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf()).param("uname", "사용자A")).andReturn()));
		assertEquals(mine, json(mockMvc.perform(get("/api/user/profile").session(userA)).andReturn()).at("/body/item/uemail").asText());

		// 다른 사용자의 이메일, 잘못된 형식, 빈 값은 거부한다
		JsonNode duplicated = json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("uemail", USER_B + "@varsql.test")).andReturn());
		assertEquals(ResultStatusCode.DUPLICATES.getCode(), duplicated.at("/header/resultCode").asInt(), "duplicated : " + duplicated);
		assertEquals("uemail", duplicated.at("/body/item").asText());
		JsonNode badMail = json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("uemail", "not-mail")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badMail.at("/header/resultCode").asInt(), "bad mail : " + badMail);
		assertEquals("uemail", badMail.at("/body/item").asText());
		JsonNode empty = json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("uemail", " ")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), empty.at("/header/resultCode").asInt(), "empty : " + empty);
		assertEquals(mine, json(mockMvc.perform(get("/api/user/profile").session(userA)).andReturn()).at("/body/item/uemail").asText());

		// 새 이메일로 바꾼다. 같은 값으로 다시 저장해도 된다
		assertSuccess(json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("uemail", "changed-a@varsql.test")).andReturn()));
		assertEquals("changed-a@varsql.test", json(mockMvc.perform(get("/api/user/profile").session(userA)).andReturn()).at("/body/item/uemail").asText());
		assertSuccess(json(mockMvc.perform(put("/api/user/profile").session(userA).with(csrf())
				.param("uname", "사용자A").param("uemail", "changed-a@varsql.test")).andReturn()));
	}

	private MockHttpServletRequestBuilder userInfo(MockHttpServletRequestBuilder builder, MockHttpSession session, String uname, String uemail) {
		return builder.session(session).with(csrf())
				.param("uname", uname).param("uemail", uemail).param("orgNm", " 회사 ").param("deptNm", "부서").param("description", "설명")
				.param("uid", "hacked").param("userRole", "ADMIN").param("blockYn", "true").param("acceptYn", "false");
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

	/**
	 * 코드 생성 템플릿 : 공통(SYSTEM)은 모든 접속에서, DB 는 그 접속에서만, 개인(USER)은 그 사용자에게만 보인다.
	 * 같은 이름의 메뉴는 공통 → DB → 개인 순으로 뒤의 것이 대신한다. 매니저는 관리하는 DB 만 고친다.
	 */
	@Test
	void codeTemplatesAreMergedByScope() throws Exception {
		saveUser(MANAGER_ID, "MANAGER");
		String db1 = vconnids.get(DB_1);
		String db2 = vconnids.get(DB_2);
		dbManagerEntityRepository.save(DBManagerEntity.builder().vconnid(db1).viewid(userInfoRepository.findByUid(MANAGER_ID).getViewid()).build());
		entityManager.flush();
		entityManager.clear();

		MockHttpSession manager = login(MANAGER_ID);
		MockHttpSession admin = login(ADMIN_ID);
		String pref1 = "/api/databases/" + findConuid(admin, DB_1) + "/preferences/";
		String pref2 = "/api/databases/" + findConuid(admin, DB_2) + "/preferences/";
		String mgmt = "/api/manager/code-templates";
		String menuKey = "main.contextmenu.serviceobject";

		// 설치할 때 기본 템플릿이 공통(SYSTEM) 데이터로 들어간다(config/db/data/table/VTCODE_TEMPLATE*.json)
		JsonNode initial = json(mockMvc.perform(get(mgmt).session(manager).param("scope", "SYSTEM")).andReturn());
		assertSuccess(initial);
		assertFalse(initial.at("/body/item/usingDefault").asBoolean(), "initial : " + initial);
		assertEquals(objectMapper.readTree(com.varsql.core.configuration.PreferencesDataFactory.getInstance().getDefaultValue(menuKey)),
				objectMapper.readTree(initial.at("/body/item/value").asText()), "설치 데이터는 기본 템플릿과 같다");
		assertTrue(menuNames(admin, pref1 + menuKey).contains("mybatis"), "default menu");

		// 공통 저장. 화면이 모르는 속성도 그대로 돌려준다
		String common = "[{\"name\":\"common\",\"note\":\"n\",\"templateInfos\":[{\"name\":\"c1\",\"viewMode\":\"dialog\",\"main\":\"COMMON\",\"custom\":7}]},{\"name\":\"only-common\",\"templateInfos\":[]}]";
		assertSuccess(json(mockMvc.perform(put(mgmt).session(manager).with(csrf()).param("scope", "SYSTEM").param("prefVal", common)).andReturn()));
		JsonNode savedCommon = json(mockMvc.perform(get(mgmt).session(manager).param("scope", "SYSTEM")).andReturn());
		assertFalse(savedCommon.at("/body/item/usingDefault").asBoolean(), "saved : " + savedCommon);
		JsonNode commonValue = objectMapper.readTree(savedCommon.at("/body/item/value").asText());
		assertEquals("n", commonValue.at("/0/note").asText(), "extra : " + commonValue);
		assertEquals(7, commonValue.at("/0/templateInfos/0/custom").asInt(), "extra : " + commonValue);
		assertEquals("dialog", commonValue.at("/0/templateInfos/0/viewMode").asText());
		assertEquals("COMMON", commonValue.at("/0/templateInfos/0/main").asText());

		// DB 별 저장 : 관리하는 DB 만
		String dbValue = "[{\"name\":\"db-menu\",\"templateInfos\":[{\"name\":\"d1\",\"main\":\"DB\"}]},{\"name\":\"common\",\"templateInfos\":[{\"name\":\"c-db\",\"main\":\"COMMON-DB\"}]}]";
		assertSuccess(json(mockMvc.perform(put(mgmt).session(manager).with(csrf()).param("scope", "DB").param("vconnid", db1).param("prefVal", dbValue)).andReturn()));
		assertForbidden(mockMvc.perform(put(mgmt).session(manager).with(csrf()).param("scope", "DB").param("vconnid", db2).param("prefVal", dbValue)).andReturn());
		assertForbidden(mockMvc.perform(get(mgmt).session(manager).param("scope", "DB").param("vconnid", db2)).andReturn());

		// 공통은 모든 접속에서 보이고, DB 템플릿은 그 접속에서만 보인다. 같은 이름(common)은 DB 것이 대신한다(자리는 그대로)
		assertEquals(java.util.List.of("common", "only-common", "db-menu"), menuNames(admin, pref1 + menuKey));
		assertEquals("COMMON-DB", menuValue(admin, pref1 + menuKey).at("/0/templateInfos/0/main").asText());
		assertEquals(java.util.List.of("common", "only-common"), menuNames(admin, pref2 + menuKey));
		assertEquals("COMMON", menuValue(admin, pref2 + menuKey).at("/0/templateInfos/0/main").asText());

		// 개인 저장 : 그 사용자의 그 접속에서만. 같은 이름(db-menu)은 개인 것이 대신한다
		String userValue = "[{\"name\":\"db-menu\",\"templateInfos\":[{\"name\":\"mine\",\"main\":\"USER\"}]},{\"name\":\"my\",\"templateInfos\":[]}]";
		assertSuccess(json(mockMvc.perform(put(pref1 + "code-templates/user").session(admin).with(csrf()).param("prefVal", userValue)).andReturn()));
		assertEquals(java.util.List.of("common", "only-common", "db-menu", "my"), menuNames(admin, pref1 + menuKey));
		assertEquals("USER", menuValue(admin, pref1 + menuKey).at("/2/templateInfos/0/main").asText());
		assertEquals(java.util.List.of("common", "only-common"), menuNames(admin, pref2 + menuKey), "other database");

		JsonNode mine = json(mockMvc.perform(get(pref1 + "code-templates/user").session(admin)).andReturn());
		assertSuccess(mine);
		assertEquals(2, objectMapper.readTree(mine.at("/body/item/value").asText()).size(), "mine : " + mine);
		// 물려받는 메뉴 : common 은 DB 것, only-common 은 공통 것
		assertEquals("DB", findBy(mine.at("/body/item/inherited"), "name", "common").path("scope").asText(), "inherited : " + mine);
		assertEquals("SYSTEM", findBy(mine.at("/body/item/inherited"), "name", "only-common").path("scope").asText(), "inherited : " + mine);
		assertEquals(1, findBy(mine.at("/body/item/inherited"), "name", "db-menu").path("templateCount").asInt(), "inherited : " + mine);

		// 다른 사용자에게는 개인 템플릿이 보이지 않는다(매니저도 사용자 화면에서는 같은 규칙)
		String managerPref1 = "/api/databases/" + findConuid(manager, DB_1) + "/preferences/";
		assertEquals(java.util.List.of("common", "only-common", "db-menu"), menuNames(manager, managerPref1 + menuKey));
		assertEquals("DB", menuValue(manager, managerPref1 + menuKey).at("/2/templateInfos/0/main").asText());

		// 예전 주소(설정 키)로 저장해도 개인 범위로 저장한다
		assertSuccess(json(mockMvc.perform(put(pref1 + menuKey).session(admin).with(csrf()).param("prefVal", "[{\"name\":\"my2\",\"templateInfos\":[]}]")).andReturn()));
		assertEquals(java.util.List.of("common", "only-common", "db-menu", "my2"), menuNames(admin, pref1 + menuKey));

		// 틀린 값 : 배열이 아님, 메뉴 이름 없음 / 겹침. 저장하지 않는다
		for (String bad : new String[] { "{}", "not json", "[{\"name\":\"\"}]", "[{\"name\":\"a\"},{\"name\":\"a\"}]", "[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"\"}]}]" }) {
			JsonNode invalid = json(mockMvc.perform(put(pref1 + "code-templates/user").session(admin).with(csrf()).param("prefVal", bad)).andReturn());
			assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalid.at("/header/resultCode").asInt(), bad + " : " + invalid);
			JsonNode invalidCommon = json(mockMvc.perform(put(mgmt).session(manager).with(csrf()).param("scope", "SYSTEM").param("prefVal", bad)).andReturn());
			assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), invalidCommon.at("/header/resultCode").asInt(), bad + " : " + invalidCommon);
		}
		assertEquals(java.util.List.of("common", "only-common", "db-menu", "my2"), menuNames(admin, pref1 + menuKey), "after invalid save");
		JsonNode badScope = json(mockMvc.perform(get(mgmt).session(manager).param("scope", "USER")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), badScope.at("/header/resultCode").asInt(), "scope : " + badScope);
		// 표시 값은 화면에서 저장할 수 없다
		JsonNode marker = json(mockMvc.perform(put(pref1 + "main.contextmenu.migrated").session(admin).with(csrf()).param("prefVal", "N")).andReturn());
		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), marker.at("/header/resultCode").asInt(), "marker : " + marker);

		// 예전 개인 설정(VTPREFERENCES 한 줄) : 새로 저장하기 전까지 개인 범위로 읽고, 기본 템플릿과 같은 메뉴는 뺀다
		String adminViewid = userInfoRepository.findByUid(ADMIN_ID).getViewid();
		com.fasterxml.jackson.databind.node.ArrayNode legacy = (com.fasterxml.jackson.databind.node.ArrayNode) objectMapper.readTree(
				com.varsql.core.configuration.PreferencesDataFactory.getInstance().getDefaultValue(menuKey));
		legacy.addObject().put("name", "legacy-menu").putArray("templateInfos").addObject().put("name", "old").put("viewMode", "editor").put("main", "OLD");
		entityManager.persist(com.varsql.web.model.entity.user.UserDBPreferencesEntity.builder().vconnid(db2).viewid(adminViewid).prefKey(menuKey).prefVal(legacy.toString()).build());
		entityManager.flush();
		entityManager.clear();
		JsonNode legacyMine = json(mockMvc.perform(get(pref2 + "code-templates/user").session(admin)).andReturn());
		JsonNode legacyValue = objectMapper.readTree(legacyMine.at("/body/item/value").asText());
		assertEquals(1, legacyValue.size(), "legacy : " + legacyMine);
		assertEquals("legacy-menu", legacyValue.at("/0/name").asText());
		assertEquals(java.util.List.of("common", "only-common", "legacy-menu"), menuNames(admin, pref2 + menuKey));

		// 개인 템플릿을 비워 저장하면 예전 값은 더 읽지 않는다. 예전 값 자체는 지우지 않는다
		assertSuccess(json(mockMvc.perform(put(pref2 + "code-templates/user").session(admin).with(csrf()).param("prefVal", "[]")).andReturn()));
		assertEquals(java.util.List.of("common", "only-common"), menuNames(admin, pref2 + menuKey));
		entityManager.flush();
		entityManager.clear();
		assertEquals(1L, entityManager.createQuery("select count(p) from UserDBPreferencesEntity p where p.vconnid = :v and p.viewid = :u and p.prefKey = :k", Long.class)
				.setParameter("v", db2).setParameter("u", adminViewid).setParameter("k", menuKey).getSingleResult(), "legacy row is kept");

		// 공통을 빈 목록으로 저장하면 기본 템플릿으로 돌아간다
		assertSuccess(json(mockMvc.perform(put(mgmt).session(manager).with(csrf()).param("scope", "SYSTEM").param("prefVal", "[]")).andReturn()));
		assertTrue(json(mockMvc.perform(get(mgmt).session(manager).param("scope", "SYSTEM")).andReturn()).at("/body/item/usingDefault").asBoolean());
		assertTrue(menuNames(admin, pref2 + menuKey).contains("mybatis"), "default again");

		// 결과 확인(템플릿 실행)
		JsonNode rendered = json(mockMvc.perform(post(mgmt + "/render").session(manager).with(csrf())
				.contentType(org.springframework.http.MediaType.APPLICATION_JSON)
				.content("{\"template\":\" ${table.name} \",\"data\":{\"table\":{\"name\":\"T1\"}},\"trim\":true}")).andReturn());
		assertSuccess(rendered);
		assertEquals("T1", rendered.at("/body/item").asText(), "render : " + rendered);

		// 일반 사용자는 매니저 API 를 쓸 수 없다
		MockHttpSession user = login(USER_A);
		assertForbidden(mockMvc.perform(get(mgmt).session(user).param("scope", "SYSTEM")).andReturn());
		assertForbidden(mockMvc.perform(put(mgmt).session(user).with(csrf()).param("scope", "SYSTEM").param("prefVal", "[]")).andReturn());
	}

	/** 설정 값(json 문자열)을 읽는다 */
	private JsonNode menuValue(MockHttpSession session, String url) throws Exception {
		JsonNode result = json(mockMvc.perform(get(url).session(session)).andReturn());
		assertSuccess(result);
		return objectMapper.readTree(result.at("/body/item").asText());
	}

	private java.util.List<String> menuNames(MockHttpSession session, String url) throws Exception {
		java.util.List<String> names = new java.util.ArrayList<>();
		menuValue(session, url).forEach((item) -> names.add(item.path("name").asText()));
		return names;
	}

	private MockHttpSession login(String uid) throws Exception {
		MvcResult mvcResult = mockMvc.perform(post("/login_check")
				.header("X-Requested-With", "XMLHttpRequest")
				.param("vsql_login_id", uid)
				.param("vsql_login_password", PW)
				.with(csrf())).andReturn();

		JsonNode result = json(mvcResult);
		assertSuccess(result);

		MockHttpSession session = (MockHttpSession) mvcResult.getRequest().getSession(false);
		assertNotNull(session);
		return session;
	}

	private String findConuid(MockHttpSession session, String dbName) throws Exception {
		JsonNode connections = json(mockMvc.perform(get("/api/user/connections").session(session)).andReturn());
		assertSuccess(connections);
		return findBy(connections.at("/body/list"), "name", dbName).path("conuid").asText();
	}

	private JsonNode findBy(JsonNode list, String field, String value) {
		for (JsonNode item : list) {
			if (value.equals(item.path(field).asText())) {
				return item;
			}
		}
		throw new AssertionError(field + "=" + value + " not found : " + list);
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
