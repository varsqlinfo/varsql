package com.varsql.web.app.ai.sql;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.util.SQLParserUtils;
import com.varsql.web.app.ai.provider.AiChatClients;
import com.varsql.web.app.ai.provider.AiModelRouter;
import com.varsql.web.app.ai.provider.AiProviderException;
import com.varsql.web.dto.ai.AiSqlRequestDTO;
import com.varsql.web.model.entity.ai.AiChatMessageEntity;
import com.varsql.web.util.SecurityUtil;

import lombok.RequiredArgsConstructor;

/**
 * AI SQL 채팅(생성 / 수정 / 오류 수정) 처리 흐름.
 *
 * <ol>
 *   <li>입력 / 모델 확인. 모델은 지금 호출할 수 있는 SQL 용 모델만 쓴다.</li>
 *   <li>질문을 먼저 저장(PENDING)하고, 끝나면 답 저장 + 질문 COMPLETED. AI 호출이 실패하면 질문을 FAILED 로 남긴다.</li>
 *   <li>테이블 고르기 : 테이블이 적으면 모두, 많으면 모델에게 이름 / 설명 목록으로 고르게 한다(1차).
 *       현재 SQL 이 쓰는 테이블과 화면에서 고른 테이블은 항상 넣는다.</li>
 *   <li>SQL 만들기(2차) : 고른 테이블의 컬럼 정보로 만든다. 모델이 테이블을 더 요청하면 실제로 있는 것만 더해 다시 부른다.</li>
 *   <li>검증 : 만든 SQL 을 SQL 파서로 확인하고, 실패하면 사유를 알려 다시 만들게 한다. 끝까지 통과하지 못하면 경고를 붙여 돌려준다.</li>
 * </ol>
 * SQL 은 여기서 실행하지 않는다. 테이블 / 컬럼 이름과 사용자가 보낸 SQL 만 AI 에 보낸다(데이터는 보내지 않는다).
 */
@Service
@RequiredArgsConstructor
public class AiSqlService {

	public static final String KIND_GENERATE = "generate";
	public static final String KIND_REFINE = "refine";
	public static final String KIND_FIX = "fix";

	private static final ObjectMapper MAPPER = new ObjectMapper();

	/** 요청 ID 형식 */
	private static final Pattern REQUEST_ID = Pattern.compile("^[A-Za-z0-9-]{8,36}$");

	private static final int MAX_MESSAGE_LENGTH = 4000;

	private static final int MAX_SQL_LENGTH = 30_000;

	/** 이 수 이하면 테이블을 고르지 않고 모두 쓴다 */
	private static final int DIRECT_TABLE_COUNT = 15;

	/** 1차에 넘기는 테이블 이름 수 상한 */
	private static final int MAX_LIST_TABLES = 1500;

	/** 2차에 넘기는 테이블 수 상한 */
	private static final int MAX_TABLES = 12;

	/** 보완(테이블 추가) + 재생성 횟수 */
	private static final int MAX_RETRIES = 2;

	/** 이전 대화로 넘기는 메시지 수 */
	private static final int HISTORY_COUNT = 8;

	private final Logger logger = LoggerFactory.getLogger(AiSqlService.class);

	private final AiModelRouter router;

	private final AiSchemaReader schemaReader;

	private final AiChatMessageService messageService;

	/** 처리 중인 대화방(사용자 + 접속 db). 한 대화방은 한 번에 하나만 처리한다 */
	private final Set<String> running = ConcurrentHashMap.newKeySet();

	/** 모델 선택지 */
	public Map<String, Object> modelOptions() {
		List<AiModelRouter.ModelOption> models = router.sqlModels();
		Map<String, Object> result = new LinkedHashMap<>();
		result.put("enabled", !models.isEmpty());
		result.put("items", models);
		return result;
	}

	public Map<String, Object> messages(String viewid, AiSqlRequestDTO dto, Integer limit, String cursor) {
		return messageService.page(viewid, dto.getVconnid(), limit, cursor, router::modelName);
	}

	/** 대화 초기화. 처리 중이면 -1 */
	public int reset(String viewid, AiSqlRequestDTO dto) {
		if (running.contains(roomKey(viewid, dto.getVconnid()))) {
			return -1;
		}
		return messageService.reset(viewid, dto.getVconnid());
	}

	/** 한 번의 요청 처리. 실패도 결과(status FAILED + failCode)로 돌려준다 */
	public Map<String, Object> process(String kind, String viewid, AiSqlRequestDTO dto) {
		try {
			return processRequest(kind, viewid, dto);
		} finally {
			// 프롬프트를 고를 때 쓴 모델 정보를 스레드에 남기지 않는다
			AiSqlPrompts.clearModel();
		}
	}

	private Map<String, Object> processRequest(String kind, String viewid, AiSqlRequestDTO dto) {
		long start = System.currentTimeMillis();
		String vconnid = dto.getVconnid();

		String message = trim(dto.getMessage());
		String fixSql = trim(dto.getSql());
		String errorMessage = trim(dto.getErrorMessage());
		if (KIND_FIX.equals(kind)) {
			if (fixSql.isEmpty() || errorMessage.isEmpty()) {
				return fail("INVALID", null, start);
			}
		} else if (message.isEmpty()) {
			return fail("INVALID", null, start);
		}
		if (message.length() > MAX_MESSAGE_LENGTH || length(dto.getCurrentSql()) > MAX_SQL_LENGTH || fixSql.length() > MAX_SQL_LENGTH) {
			return fail("TOO_LONG", null, start);
		}

		List<AiModelRouter.ModelOption> models = router.sqlModels();
		if (models.isEmpty()) {
			return fail("NOT_CONFIGURED", null, start);
		}
		String modelId = pickModel(models, dto.getModelId());
		// 프롬프트는 이 모델(또는 그 Provider)에 지정한 것을 먼저 쓴다
		AiSqlPrompts.selectModel(modelId);

		String requestId = dto.getRequestId() != null && REQUEST_ID.matcher(dto.getRequestId()).matches() ? dto.getRequestId() : newId();
		if (messageService.exists(requestId)) {
			return fail("DUPLICATE", null, start);
		}

		String roomKey = roomKey(viewid, vconnid);
		if (!running.add(roomKey)) {
			return fail("BUSY", null, start);
		}

		try {
			// 이전 대화는 이번 질문을 저장하기 전에 읽는다
			List<AiChatMessageEntity> history = messageService.recent(viewid, vconnid, HISTORY_COUNT);
			AiChatMessageEntity baseMessage = KIND_REFINE.equals(kind) ? messageService.find(viewid, vconnid, dto.getBaseMessageId()) : null;
			String baseMessageSql = baseMessage != null && AiChatMessageEntity.ROLE_ASSISTANT.equals(baseMessage.getRole())
					? AiChatMessageService.content(baseMessage).path("sql").asText("") : "";

			// 고칠 SQL : 고른 이전 답 > 화면이 보낸 SQL > 가장 최근에 만든 SQL
			String currentSql;
			boolean fromEditor = false;
			if (KIND_FIX.equals(kind)) {
				currentSql = fixSql;
			} else if (!baseMessageSql.isEmpty()) {
				currentSql = baseMessageSql;
			} else if (!trim(dto.getCurrentSql()).isEmpty()) {
				currentSql = dto.getCurrentSql();
				fromEditor = true;
			} else {
				currentSql = KIND_REFINE.equals(kind) ? lastSql(history) : "";
			}
			if (KIND_REFINE.equals(kind) && currentSql.isEmpty()) {
				// 고칠 SQL 이 없으면 새로 만든다
				kind = KIND_GENERATE;
			}

			// 선택 영역만 고치기 : 화면이 보낸 SQL 의 그 위치에 그 내용이 있을 때만
			int selectionStart = dto.getSelectionStart() == null ? -1 : dto.getSelectionStart();
			int selectionEnd = dto.getSelectionEnd() == null ? -1 : dto.getSelectionEnd();
			String selectedSql = dto.getSelectedSql() == null ? "" : dto.getSelectedSql();
			boolean selectionOnly = KIND_REFINE.equals(kind) && fromEditor && !selectedSql.trim().isEmpty() && selectionStart >= 0
					&& selectionEnd <= currentSql.length() && selectionStart < selectionEnd
					&& currentSql.substring(selectionStart, selectionEnd).equals(selectedSql);

			ObjectNode questionContent = MAPPER.createObjectNode();
			questionContent.put("message", KIND_FIX.equals(kind) && message.isEmpty() ? abbreviate(errorMessage, 500) : message);
			if (selectionOnly) questionContent.put("selectionOnly", true);
			if (!baseMessageSql.isEmpty()) questionContent.put("baseMessageId", baseMessage.getMessageId());
			messageService.saveQuestion(viewid, vconnid, requestId, kind, questionContent);

			try {
				Generation generation = generate(kind, dto, modelId, message, currentSql, selectionOnly ? selectedSql : null, selectionStart, selectionEnd,
						errorMessage, historyText(history));

				ObjectNode answer = generation.content;
				String answerId = newId();
				AiChatMessageEntity saved = messageService.saveAnswer(viewid, vconnid, requestId, answerId, kind, modelId, answer, generation.tokens);

				Map<String, Object> result = MAPPER.convertValue(answer, MAPPER.getTypeFactory().constructMapType(LinkedHashMap.class, String.class, Object.class));
				result.put("messageId", answerId);
				result.put("userMessageId", requestId);
				result.put("kind", kind);
				result.put("regDt", AiChatMessageService.formatTime(saved.getRegDt()));
				result.put("tokenCount", generation.tokens);
				result.put("modelId", modelId);
				result.put("modelName", router.modelName(modelId));
				result.put("elapsed", System.currentTimeMillis() - start);
				return result;
			} catch (AiProviderException e) {
				failQuestion(requestId);
				return fail(e.getType().name(), requestId, start);
			} catch (RuntimeException e) {
				logger.error("ai sql fail. kind : {}, vconnid : {}", kind, vconnid, e);
				failQuestion(requestId);
				return fail("ERROR", requestId, start);
			}
		} finally {
			running.remove(roomKey);
		}
	}

	/** 한 번의 생성 결과 */
	private static class Generation {
		ObjectNode content;
		int tokens;
	}

	private Generation generate(String kind, AiSqlRequestDTO dto, String modelId, String message, String currentSql, String selectedSql,
			int selectionStart, int selectionEnd, String errorMessage, String history) {
		Generation generation = new Generation();
		DBVenderType dbType = DBVenderType.getDBType(dto.getDbType());
		String dialect = dbType.name();
		boolean selectionOnly = selectedSql != null;

		// 모델에게 보내는 문구는 사용자 언어의 프롬프트 파일에서 읽는다(AiSqlPrompts)
		String language = userLanguage();
		String question = message.isEmpty() ? AiSqlPrompts.fixRequest(language) : message;

		// 테이블 고르기
		List<AiSchemaReader.Table> all = schemaReader.tables(dto);
		Map<String, AiSchemaReader.Table> byName = new HashMap<>();
		for (AiSchemaReader.Table table : all) {
			byName.putIfAbsent(table.name.toLowerCase(Locale.ROOT), table);
		}

		Set<AiSchemaReader.Table> chosen = new LinkedHashSet<>();
		addExisting(chosen, byName, dto.getSelectedTables() == null ? List.of() : List.of(dto.getSelectedTables()));
		addExisting(chosen, byName, tableNames(currentSql, dbType));

		if (all.size() <= DIRECT_TABLE_COUNT) {
			chosen.addAll(all);
		} else if (!(KIND_FIX.equals(kind) && !chosen.isEmpty())) {
			List<AiSchemaReader.Table> list = all.size() > MAX_LIST_TABLES ? all.subList(0, MAX_LIST_TABLES) : all;
			AiChatClients.Result selected = router.chat(modelId, AiSqlPrompts.tableSelectionSystem(language, dialect, MAX_TABLES),
					List.of(AiChatClients.Message.user(AiSqlPrompts.tableSelectionUser(language, list, history, question, currentSql))), true);
			generation.tokens += selected.tokens;
			JsonNode json = parseJson(selected.text);
			List<String> names = new ArrayList<>();
			if (json != null) {
				for (JsonNode name : json.path("tables")) {
					if (names.size() >= MAX_TABLES) break;
					names.add(name.asText(""));
				}
			}
			addExisting(chosen, byName, names);
		}

		List<AiSchemaReader.Table> tables = new ArrayList<>(chosen);
		schemaReader.loadColumns(dto, tables);

		// SQL 만들기
		String system = AiSqlPrompts.generationSystem(language, dialect, kind, selectionOnly);
		List<AiChatClients.Message> messages = new ArrayList<>();
		messages.add(AiChatClients.Message.user(AiSqlPrompts.generationUser(language, tables, history, question, currentSql, selectedSql,
				KIND_FIX.equals(kind) ? errorMessage : null)));

		ObjectNode content = MAPPER.createObjectNode();
		for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
			boolean last = attempt == MAX_RETRIES;
			AiChatClients.Result response = router.chat(modelId, system, messages, true);
			generation.tokens += response.tokens;
			JsonNode json = parseJson(response.text);

			if (json == null) {
				if (last) {
					content = failContent("FORMAT");
					break;
				}
				messages.add(AiChatClients.Message.assistant(response.text));
				messages.add(AiChatClients.Message.user(AiSqlPrompts.retryFormatUser(language)));
				continue;
			}

			String status = json.path("status").asText("SUCCESS").toUpperCase(Locale.ROOT);
			content = MAPPER.createObjectNode();
			content.put("message", text(json, "explanation"));

			if ("NEED_MORE_SCHEMA".equals(status)) {
				List<String> missing = strings(json.path("missingTables"));
				Set<AiSchemaReader.Table> added = new LinkedHashSet<>();
				addExisting(added, byName, missing);
				added.removeAll(tables);
				if (!last && !added.isEmpty() && tables.size() + added.size() <= MAX_TABLES * 2) {
					List<AiSchemaReader.Table> addedList = new ArrayList<>(added);
					schemaReader.loadColumns(dto, addedList);
					tables.addAll(addedList);
					messages.add(AiChatClients.Message.assistant(response.text));
					messages.add(AiChatClients.Message.user(AiSqlPrompts.moreSchemaUser(language, addedList)));
					continue;
				}
				content.put("resultStatus", "NEED_MORE_SCHEMA");
				putStrings(content, "missingTables", missing);
				break;
			}

			if ("NEED_CLARIFICATION".equals(status)) {
				content.put("resultStatus", "NEED_CLARIFICATION");
				content.put("question", text(json, "question"));
				break;
			}

			if (!"SUCCESS".equals(status)) {
				content.put("resultStatus", "FAILED");
				break;
			}

			String selectionSql = selectionOnly ? firstText(json, "selectionSql", "sql") : "";
			String sql = selectionOnly
					? currentSql.substring(0, selectionStart) + selectionSql + currentSql.substring(selectionEnd)
					: stripSemicolon(text(json, "sql"));
			if (sql.trim().isEmpty() || (selectionOnly && selectionSql.trim().isEmpty())) {
				if (last) {
					content = failContent("FORMAT");
					break;
				}
				messages.add(AiChatClients.Message.assistant(response.text));
				messages.add(AiChatClients.Message.user(AiSqlPrompts.retryEmptyUser(language)));
				continue;
			}

			List<String> warnings = strings(json.path("warnings"));
			String invalid = validate(sql, dbType);
			if (invalid != null) {
				if (!last) {
					messages.add(AiChatClients.Message.assistant(response.text));
					messages.add(AiChatClients.Message.user(AiSqlPrompts.retryUser(language, invalid)));
					continue;
				}
				// 끝까지 통과하지 못하면 사용자가 판단하게 경고를 붙여 준다(파서가 모르는 문법일 수 있다)
				content.put("syntaxWarning", abbreviate(invalid, 500));
			}

			content.put("resultStatus", "SUCCESS");
			content.put("sql", sql);
			if (selectionOnly) content.put("selectionSql", selectionSql);
			putStrings(content, "tables", strings(json.path("usedTables")));
			putStrings(content, "warnings", warnings);
			ArrayNode parameters = MAPPER.createArrayNode();
			for (JsonNode parameter : json.path("parameters")) {
				String name = parameter.path("name").asText("").trim();
				if (!name.isEmpty()) {
					parameters.addObject().put("name", name).put("description", parameter.path("description").asText(""));
				}
			}
			if (parameters.size() > 0) content.set("parameters", parameters);
			break;
		}

		generation.content = content;
		return generation;
	}

	/** 로그인한 사용자의 언어(규칙 파일을 고르는 데 쓴다). 알 수 없으면 null → 기본 언어 */
	private String userLanguage() {
		try {
			Locale locale = SecurityUtil.loginInfo().getUserLocale();
			return locale == null ? null : locale.getLanguage();
		} catch (RuntimeException e) {
			return null;
		}
	}

	/** SQL 문법 확인. 문제가 없으면 null, 있으면 사유 */
	String validate(String sql, DBVenderType dbType) {
		try {
			Map<String, Object> param = new HashMap<>();
			for (String name : SQLParserUtils.parameterNames(sql)) {
				param.put(name, "1");
			}
			SQLParserUtils.validDynamicSqlResult(null, sql, param, dbType);
			return null;
		} catch (Exception e) {
			return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
		}
	}

	/** SQL 이 쓰는 테이블 이름(읽을 수 없으면 빈 목록) */
	private List<String> tableNames(String sql, DBVenderType dbType) {
		if (sql == null || sql.trim().isEmpty()) {
			return List.of();
		}
		try {
			Map<String, Object> param = new HashMap<>();
			for (String name : SQLParserUtils.parameterNames(sql)) {
				param.put(name, "1");
			}
			List<String> names = new ArrayList<>();
			for (String name : SQLParserUtils.validDynamicSqlResult(null, sql, param, dbType).tableNames()) {
				// 스키마가 붙은 이름은 마지막 부분만 쓴다
				int dot = name.lastIndexOf('.');
				names.add((dot >= 0 ? name.substring(dot + 1) : name).replaceAll("[\"`\\[\\]]", ""));
			}
			return names;
		} catch (Exception e) {
			return List.of();
		}
	}

	private void addExisting(Collection<AiSchemaReader.Table> target, Map<String, AiSchemaReader.Table> byName, Collection<String> names) {
		for (String name : names) {
			if (name == null) continue;
			String key = name.trim().toLowerCase(Locale.ROOT);
			int dot = key.lastIndexOf('.');
			AiSchemaReader.Table table = byName.get(dot >= 0 ? key.substring(dot + 1) : key);
			if (table != null) target.add(table);
		}
	}

	/** 이전 대화 요약(요청 / 답의 SQL 또는 되물음) */
	private String historyText(List<AiChatMessageEntity> history) {
		String language = userLanguage();
		StringBuilder sb = new StringBuilder();
		for (AiChatMessageEntity item : history) {
			JsonNode content = AiChatMessageService.content(item);
			if (AiChatMessageEntity.ROLE_USER.equals(item.getRole())) {
				if (!AiChatMessageEntity.STATUS_COMPLETED.equals(item.getStatus())) continue;
				sb.append(AiSqlPrompts.label(language, "history-user")).append(": ").append(abbreviate(content.path("message").asText(""), 500)).append('\n');
			} else {
				String sql = content.path("sql").asText("");
				if (!sql.isEmpty()) {
					sb.append(AiSqlPrompts.label(language, "history-sql")).append(":\n").append(abbreviate(sql, 3000)).append('\n');
				} else if (!content.path("question").asText("").isEmpty()) {
					sb.append(AiSqlPrompts.label(language, "history-question")).append(": ").append(abbreviate(content.path("question").asText(""), 500)).append('\n');
				}
			}
		}
		return sb.toString();
	}

	private String lastSql(List<AiChatMessageEntity> history) {
		for (int i = history.size() - 1; i >= 0; i--) {
			AiChatMessageEntity item = history.get(i);
			if (AiChatMessageEntity.ROLE_ASSISTANT.equals(item.getRole())) {
				String sql = AiChatMessageService.content(item).path("sql").asText("");
				if (!sql.isEmpty()) return sql;
			}
		}
		return "";
	}

	private void failQuestion(String requestId) {
		try {
			messageService.failQuestion(requestId);
		} catch (RuntimeException e) {
			// 이 처리가 실패해도 원래 오류를 가리지 않는다
			logger.warn("ai question fail update error : {}", e.getMessage());
		}
	}

	private String pickModel(List<AiModelRouter.ModelOption> models, String requested) {
		for (AiModelRouter.ModelOption model : models) {
			if (model.value.equals(requested)) return model.value;
		}
		for (AiModelRouter.ModelOption model : models) {
			if (model.defaultModel) return model.value;
		}
		return models.get(0).value;
	}

	private Map<String, Object> fail(String failCode, String userMessageId, long start) {
		Map<String, Object> result = new LinkedHashMap<>();
		result.put("resultStatus", "FAILED");
		result.put("failCode", failCode);
		result.put("messageId", null);
		result.put("userMessageId", userMessageId);
		result.put("elapsed", System.currentTimeMillis() - start);
		return result;
	}

	private static ObjectNode failContent(String failCode) {
		ObjectNode content = MAPPER.createObjectNode();
		content.put("resultStatus", "FAILED");
		content.put("failCode", failCode);
		return content;
	}

	/** 모델 답에서 JSON 객체를 꺼낸다(코드 블록 / 앞뒤 설명이 붙어도). 없으면 null */
	static JsonNode parseJson(String text) {
		if (text == null) return null;
		int start = text.indexOf('{');
		int end = text.lastIndexOf('}');
		if (start < 0 || end <= start) return null;
		try {
			JsonNode node = MAPPER.readTree(text.substring(start, end + 1));
			return node.isObject() ? node : null;
		} catch (Exception e) {
			return null;
		}
	}

	private static List<String> strings(JsonNode array) {
		List<String> result = new ArrayList<>();
		if (array != null && array.isArray()) {
			for (JsonNode item : array) {
				String value = item.asText("").trim();
				if (!value.isEmpty() && result.size() < 50) result.add(value);
			}
		}
		return result;
	}

	private static void putStrings(ObjectNode content, String name, List<String> values) {
		if (values.isEmpty()) return;
		ArrayNode array = content.putArray(name);
		values.forEach(array::add);
	}

	private static String text(JsonNode json, String name) {
		JsonNode value = json.path(name);
		return value.isTextual() ? value.asText() : "";
	}

	private static String firstText(JsonNode json, String first, String second) {
		String value = text(json, first);
		return value.trim().isEmpty() ? text(json, second) : value;
	}

	/** 문장 하나의 끝 세미콜론은 뗀다(에디터에 넣기 좋게) */
	private static String stripSemicolon(String sql) {
		String value = sql.trim();
		if (value.endsWith(";") && value.indexOf(';') == value.length() - 1) {
			return value.substring(0, value.length() - 1).trim();
		}
		return value;
	}

	private static String roomKey(String viewid, String vconnid) {
		return viewid + "|" + vconnid;
	}

	private static String newId() {
		return UUID.randomUUID().toString().replace("-", "");
	}

	private static String trim(String value) {
		return value == null ? "" : value.trim();
	}

	private static int length(String value) {
		return value == null ? 0 : value.length();
	}

	private static String abbreviate(String value, int max) {
		return value.length() > max ? value.substring(0, max) + "..." : value;
	}
}
