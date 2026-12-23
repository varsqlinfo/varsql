package com.varsql.web.app.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.web.app.admin.service.AiPromptServiceImpl;
import com.varsql.web.app.ai.sql.AiSqlPrompts;

/**
 * 설치할 때 넣는 AI 프롬프트 기본 데이터(varsql-core 의 config/db/data/table/VTAI_PROMPT*.json).
 * 프롬프트 파일(resources/ai/sql-prompt_{언어}.md)을 고치면 node deploy/ai/gen-prompt-data.mjs 로 다시 만들어야 한다.
 */
class AiPromptSeedDataTest {

	private static final ObjectMapper MAPPER = new ObjectMapper();

	private static final String REGENERATE = " (sql-prompt_*.md 를 고쳤으면 node deploy/ai/gen-prompt-data.mjs 를 다시 실행한다)";

	private static JsonNode read(String name) throws Exception {
		try (InputStream in = AiPromptSeedDataTest.class.getClassLoader().getResourceAsStream("config/db/data/table/" + name)) {
			assertNotNull(in, name);
			return MAPPER.readTree(in);
		}
	}

	/** 컬럼 이름 → alias */
	private static Map<String, String> aliases(JsonNode root) {
		Map<String, String> aliases = new HashMap<>();
		for (JsonNode column : root.path("metadata").path("exportInfo").path("columns")) {
			aliases.put(column.path("name").asText(), column.path("alias").asText());
		}
		return aliases;
	}

	@Test
	void seedPromptsMatchPromptFiles() throws Exception {
		JsonNode root = read("VTAI_PROMPT.json");
		Map<String, String> alias = aliases(root);
		assertEquals(AiPromptServiceImpl.PROMPT_TYPES.size(), root.path("items").size());

		Map<String, String> configs = new HashMap<>();
		int index = 0;
		for (JsonNode item : root.path("items")) {
			String type = item.path(alias.get("PROMPT_TYPE")).asText();
			assertEquals(AiPromptServiceImpl.PROMPT_TYPES.get(index++), type);
			assertEquals("Y", item.path(alias.get("USE_YN")).asText());
			assertEquals(1, item.path(alias.get("CURRENT_VERSION")).asInt());
			assertEquals(1, item.path(alias.get("PUBLISHED_VERSION")).asInt());
			assertTrue(item.path(alias.get("PROMPT_ID")).asText().length() <= 32);

			String config = item.path(alias.get("PROMPT_CONFIG")).asText();
			configs.put(item.path(alias.get("PROMPT_ID")).asText(), config);
			JsonNode contents = MAPPER.readTree(config).path("contents");
			for (String language : AiSqlPrompts.PROMPT_LANGUAGES) {
				String text = contents.path(language).asText();
				assertEquals(AiSqlPrompts.defaultContent(type, language), text, type + " / " + language + REGENERATE);
				if (AiSqlPrompts.TYPE_COMMON.equals(type)) {
					assertEquals(null, AiSqlPrompts.validateCommon(text), language);
				}
			}
		}

		// 버전 1 이 같은 내용으로 있고 게시되어 있다
		JsonNode versions = read("VTAI_PROMPT_VERSION.json");
		Map<String, String> versionAlias = aliases(versions);
		assertEquals(configs.size(), versions.path("items").size());
		for (JsonNode item : versions.path("items")) {
			assertEquals(1, item.path(versionAlias.get("VERSION")).asInt());
			assertEquals("CREATE", item.path(versionAlias.get("VERSION_ACTION")).asText());
			assertTrue(item.path(versionAlias.get("PUBLISHED_DT")).isNumber());
			assertEquals(configs.get(item.path(versionAlias.get("PROMPT_ID")).asText()), item.path(versionAlias.get("PROMPT_CONFIG")).asText());
		}
	}

	/** 기본 데이터를 그대로 게시한 것과 파일만 쓰는 것의 프롬프트가 같다 */
	@Test
	void seedPromptsBuildTheSamePrompt() throws Exception {
		JsonNode root = read("VTAI_PROMPT.json");
		Map<String, String> alias = aliases(root);
		Map<String, JsonNode> contents = new HashMap<>();
		for (JsonNode item : root.path("items")) {
			contents.put(item.path(alias.get("PROMPT_TYPE")).asText(), MAPPER.readTree(item.path(alias.get("PROMPT_CONFIG")).asText()).path("contents"));
		}
		for (String language : AiSqlPrompts.PROMPT_LANGUAGES) {
			AiSqlPrompts.setOverrides(null);
			String expected = AiSqlPrompts.generationSystem(language, "H2", "generate", true);
			String expectedSelection = AiSqlPrompts.tableSelectionSystem(language, "H2", 5);
			try {
				AiSqlPrompts.setOverrides((type, lang, modelId) -> contents.get(type).path(lang).asText(null));
				assertEquals(expected, AiSqlPrompts.generationSystem(language, "H2", "generate", true));
				assertEquals(expectedSelection, AiSqlPrompts.tableSelectionSystem(language, "H2", 5));
			} finally {
				AiSqlPrompts.setOverrides(null);
			}
		}
	}
}
