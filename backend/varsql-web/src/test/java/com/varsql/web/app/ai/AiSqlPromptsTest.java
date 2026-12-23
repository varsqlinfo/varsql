package com.varsql.web.app.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.web.app.ai.sql.AiSqlPrompts;

/**
 * AI SQL 프롬프트 : 모델에게 보내는 문구는 모두 resources/ai/sql-prompt_{언어}.md 에서 읽는다.
 */
class AiSqlPromptsTest {

	@Test
	void promptIsReadInTheUserLanguage() {
		String en = AiSqlPrompts.generationSystem("en", "ORACLE", "generate", false);
		assertTrue(en.startsWith("You are a ORACLE SQL expert"));
		assertTrue(en.contains("## INSERT\n"));
		assertTrue(en.contains("## UPDATE\n"));
		assertTrue(en.contains("## DELETE\n"));
		assertTrue(en.contains("- A new table, view, index, sequence or column may use a new name."));
		assertTrue(en.contains("audit columns"));
		assertTrue(en.contains("<referenced table>_id"));
		assertTrue(en.trim().endsWith("\"question\":\"\"}"));
		assertTrue(AiSqlPrompts.generationSystem("ko", "ORACLE", "generate", false).startsWith("당신은 SQL 편집기 안에서 일하는 ORACLE SQL 전문가입니다."));
		assertTrue(AiSqlPrompts.generationSystem("ja", "ORACLE", "generate", false).contains("## 文の種類"));
		assertTrue(AiSqlPrompts.generationSystem("zh", "ORACLE", "generate", false).contains("## 语句类型"));
		// 주석 · 구역 이름 줄 · 자리표시자는 보내지 않는다. 응답 형식은 규칙 뒤에 온다
		assertFalse(en.contains("<!--"));
		assertFalse(en.contains("-->"));
		assertFalse(en.contains("# generation"));
		assertFalse(en.contains("{DIALECT}"));
		assertTrue(en.indexOf("## DDL") < en.indexOf("Answer with one JSON object only"));
	}

	@Test
	void unknownLanguageFallsBackToEnglish() {
		String en = AiSqlPrompts.generationSystem("en", "H2", "generate", false);
		assertEquals(en, AiSqlPrompts.generationSystem(null, "H2", "generate", false));
		assertEquals(en, AiSqlPrompts.generationSystem("fr", "H2", "generate", false));
		assertEquals(en, AiSqlPrompts.generationSystem("en-US", "H2", "generate", false));
		assertTrue(AiSqlPrompts.generationSystem("ko_KR", "H2", "generate", false).contains("## 문장 종류"));
	}

	@Test
	void taskAndSelectionRulesAreAddedOnlyWhenNeeded() {
		String generate = AiSqlPrompts.generationSystem("en", "H2", "generate", false);
		assertFalse(generate.contains("The task is to"));
		assertFalse(generate.contains("Only the selected part"));
		assertTrue(AiSqlPrompts.generationSystem("en", "H2", "fix", false).contains("The task is to fix the SQL"));
		String refine = AiSqlPrompts.generationSystem("en", "H2", "refine", true);
		assertTrue(refine.contains("The task is to modify the current SQL"));
		assertTrue(refine.contains("Only the selected part"));
	}

	@Test
	void otherMessagesComeFromTheFile() {
		String selection = AiSqlPrompts.tableSelectionSystem("en", "MYSQL", 8);
		assertTrue(selection.contains("Database : MYSQL"));
		assertTrue(selection.contains("Choose at most 8 tables."));
		assertTrue(AiSqlPrompts.tableSelectionSystem("ko", "MYSQL", 8).contains("최대 8개까지 고른다."));

		String user = AiSqlPrompts.generationUser("ko", List.of(), "사용자: 이전", "주문 수", "select 1", null, "ORA-00942");
		assertTrue(user.startsWith("스키마:\n(테이블 정보 없음)\n"));
		assertTrue(user.contains("\n이전 대화:\n사용자: 이전\n"));
		assertTrue(user.contains("\n현재 SQL:\nselect 1\n"));
		assertTrue(user.contains("\nSQL 실행 오류:\nORA-00942\n"));
		assertTrue(user.endsWith("\n요청:\n주문 수\n"));
		assertTrue(AiSqlPrompts.generationUser("en", List.of(), null, "count", null, null, null).startsWith("Schema:\n(no table information)\n"));

		assertTrue(AiSqlPrompts.retryUser("en", "syntax error at 3").contains("\nsyntax error at 3\n"));
		assertEquals("Fix the SQL so that the error no longer occurs.", AiSqlPrompts.fixRequest("en"));
		assertEquals("SQL 이 비어 있습니다. 같은 JSON 형식으로 다시 답하세요.", AiSqlPrompts.retryEmptyUser("ko"));
		assertEquals("user", AiSqlPrompts.label("en", "history-user"));
		assertEquals("사용자", AiSqlPrompts.label("ko", "history-user"));
	}

	/** 지원 언어마다 파일이 있고, 구역과 규칙 수가 서로 같아야 한다(한 언어만 고치는 것을 막는다) */
	@Test
	void everySupportedLanguageHasTheSameShape() throws Exception {
		List<String> shapes = new ArrayList<>();
		for (LocaleConstants locale : LocaleConstants.values()) {
			String resource = "ai/sql-prompt_" + locale.getLocaleCode() + ".md";
			// 구역 / labels 가 빠지면 여기서 IllegalStateException
			AiSqlPrompts.generationSystem(locale.getLocaleCode(), "H2", "generate", false);
			try (InputStream in = AiSqlPrompts.class.getClassLoader().getResourceAsStream(resource)) {
				assertTrue(in != null, resource);
				String text = new String(in.readAllBytes(), StandardCharsets.UTF_8).replaceAll("(?s)<!--.*?-->", "");
				assertTrue(text.contains("{DIALECT}") && text.contains("{MAX_TABLES}") && text.contains("{REASON}"), resource);
				StringBuilder shape = new StringBuilder();
				for (String line : text.split("\\R")) {
					if (line.startsWith("# ")) shape.append('\n').append(line);
					else if (line.startsWith("## ")) shape.append('#');
					else if (line.startsWith("- ")) shape.append('-');
				}
				shapes.add(shape.toString());
			}
		}
		assertEquals(4, shapes.size());
		for (String shape : shapes) {
			assertEquals(shapes.get(0), shape);
		}
	}

	/** 게시한 프롬프트(VTAI_PROMPT)가 있으면 그 종류 / 언어만 덮어쓴다 */
	@Test
	void publishedPromptOverridesDefaults() {
		try {
			String common = AiSqlPrompts.defaultContent(AiSqlPrompts.TYPE_COMMON, "en").replace("You are a {DIALECT} SQL expert", "You are the {DIALECT} helper");
			AiSqlPrompts.setOverrides((type, language, modelId) -> {
				if (!"en".equals(language)) return null;
				if ("common".equals(type)) return common;
				if ("ddl".equals(type)) return "## DDL\n\n- custom ddl rule";
				return null;
			});
			String en = AiSqlPrompts.generationSystem("en", "H2", "generate", false);
			assertTrue(en.startsWith("You are the H2 helper"));
			assertTrue(en.contains("- custom ddl rule"));
			assertFalse(en.contains("audit columns"));
			// 덮어쓰지 않은 종류와 언어는 기본값
			assertTrue(en.contains("## SELECT"));
			assertTrue(AiSqlPrompts.generationSystem("ko", "H2", "generate", false).startsWith("당신은 SQL 편집기 안에서 일하는 H2 SQL 전문가입니다."));

			// 구역이 빠진 공통 프롬프트는 쓰지 않고 기본값으로 답한다
			AiSqlPrompts.setOverrides((type, language, modelId) -> "common".equals(type) ? "# generation\n\nbroken {DIALECT}" : null);
			assertTrue(AiSqlPrompts.generationSystem("en", "H2", "generate", false).startsWith("You are a H2 SQL expert"));
		} finally {
			AiSqlPrompts.setOverrides(null);
		}
	}

	/** 프롬프트는 요청에 쓰는 모델에 따라 달라질 수 있다 */
	@Test
	void promptDependsOnSelectedModel() {
		try {
			AiSqlPrompts.setOverrides((type, language, modelId) -> "ddl".equals(type) && "m1".equals(modelId) ? "## DDL\n\n- rule for m1" : null);
			assertFalse(AiSqlPrompts.generationSystem("en", "H2", "generate", false).contains("- rule for m1"));
			AiSqlPrompts.selectModel("m1");
			assertTrue(AiSqlPrompts.generationSystem("en", "H2", "generate", false).contains("- rule for m1"));
			AiSqlPrompts.selectModel("m2");
			assertFalse(AiSqlPrompts.generationSystem("en", "H2", "generate", false).contains("- rule for m1"));
			AiSqlPrompts.clearModel();
			assertFalse(AiSqlPrompts.generationSystem("en", "H2", "generate", false).contains("- rule for m1"));
		} finally {
			AiSqlPrompts.clearModel();
			AiSqlPrompts.setOverrides(null);
		}
	}

	@Test
	void commonPromptValidation() {
		String common = AiSqlPrompts.defaultContent(AiSqlPrompts.TYPE_COMMON, "ko");
		assertEquals(null, AiSqlPrompts.validateCommon(common));
		assertEquals("section is missing : # retry-empty", AiSqlPrompts.validateCommon(common.replace("# retry-empty", "# retry-emptyx")));
		assertEquals("label is missing : request", AiSqlPrompts.validateCommon(common.replace("- request:", "- requests:")));
		assertEquals("placeholder is missing : {REASON} in # retry-invalid", AiSqlPrompts.validateCommon(common.replace("{REASON}", "")));
		assertTrue(AiSqlPrompts.defaultContent("select", "en").startsWith("## SELECT"));
	}
}
