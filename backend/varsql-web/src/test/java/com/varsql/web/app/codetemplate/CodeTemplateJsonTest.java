package com.varsql.web.app.codetemplate;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

class CodeTemplateJsonTest {

	private static List<String> names(ArrayNode groups) {
		List<String> names = new ArrayList<>();
		groups.forEach((group) -> names.add(group.path("name").asText()));
		return names;
	}

	@Test
	void parseAcceptsArrayOnly() {
		assertEquals(0, CodeTemplateJson.parse(null).size());
		assertEquals(0, CodeTemplateJson.parse("  ").size());
		assertEquals(1, CodeTemplateJson.parse("[{\"name\":\"a\"}]").size());
		assertThrows(CodeTemplateJson.InvalidValueException.class, () -> CodeTemplateJson.parse("{}"));
		assertThrows(CodeTemplateJson.InvalidValueException.class, () -> CodeTemplateJson.parse("oops"));
		// 저장돼 있던 값이 깨졌으면 빈 목록으로 본다
		assertEquals(0, CodeTemplateJson.parseLenient("oops").size());
	}

	@Test
	void mergeReplacesSameNameInPlaceAndAppendsOthers() {
		ArrayNode system = CodeTemplateJson.parse("[{\"name\":\"a\",\"v\":\"S\"},{\"name\":\"b\",\"v\":\"S\"}]");
		ArrayNode db = CodeTemplateJson.parse("[{\"name\":\"c\",\"v\":\"D\"},{\"name\":\"a\",\"v\":\"D\"}]");
		ArrayNode user = CodeTemplateJson.parse("[{\"name\":\" c \",\"v\":\"U\"},{\"name\":\"d\",\"v\":\"U\"}]");

		ArrayNode merged = CodeTemplateJson.merge(system, db, user);
		assertEquals(List.of("a", "b", "c", "d"), names(merged).stream().map(String::trim).toList());
		assertEquals("D", merged.get(0).path("v").asText());
		assertEquals("S", merged.get(1).path("v").asText());
		assertEquals("U", merged.get(2).path("v").asText());
		assertEquals("U", merged.get(3).path("v").asText());

		assertEquals(List.of("a", "b"), names(CodeTemplateJson.merge(system, null, CodeTemplateJson.emptyArray())));
	}

	@Test
	void validateChecksNamesAndShape() {
		CodeTemplateJson.validate(CodeTemplateJson.parse("[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"t\",\"main\":\"\"}]},{\"name\":\"b\"}]"));
		for (String bad : new String[] {
				"[1]", "[{\"name\":\" \"}]", "[{\"name\":\"a\"},{\"name\":\" a \"}]", "[{\"name\":\"a\",\"templateInfos\":{}}]",
				"[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"\"}]}]", "[{\"name\":\"" + "x".repeat(251) + "\"}]" }) {
			assertThrows(CodeTemplateJson.InvalidValueException.class, () -> CodeTemplateJson.validate(CodeTemplateJson.parse(bad)), bad);
		}
	}

	@Test
	void extraPropertiesRoundTrip() {
		JsonNode template = CodeTemplateJson.parse("[{\"name\":\"t\",\"viewMode\":\"dialog\",\"main\":\"M\",\"custom\":1,\"props\":[1,2]}]").get(0);
		String extra = CodeTemplateJson.extraOf(template, "name", "viewMode", "main");
		assertEquals("{\"custom\":1,\"props\":[1,2]}", extra);
		assertNull(CodeTemplateJson.extraOf(CodeTemplateJson.parse("[{\"name\":\"t\"}]").get(0), "name"));

		ObjectNode target = CodeTemplateJson.object();
		target.put("name", "t");
		CodeTemplateJson.putExtra(target, extra);
		// 이미 있는 속성은 덮어쓰지 않는다. 깨진 값은 버린다
		CodeTemplateJson.putExtra(target, "{\"name\":\"other\"}");
		CodeTemplateJson.putExtra(target, "broken");
		assertEquals("{\"name\":\"t\",\"custom\":1,\"props\":[1,2]}", CodeTemplateJson.write(target));
		assertEquals("dialog", CodeTemplateJson.viewMode(template));
		assertEquals("editor", CodeTemplateJson.viewMode(target));
	}

	@Test
	void withoutSameDropsGroupsEqualToBase() {
		ArrayNode base = CodeTemplateJson.parse("[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"t\",\"viewMode\":\"editor\",\"main\":\"\\n line1\\r\\nline2 \"}]},{\"name\":\"b\",\"templateInfos\":[]}]");
		// a : 줄바꿈 표기와 앞뒤 공백만 다르다(같다). b : 하위 메뉴를 더했다(다르다). c : 새 메뉴
		ArrayNode mine = CodeTemplateJson.parse("[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"t\",\"main\":\"line1\\nline2\"}]},{\"name\":\"b\",\"templateInfos\":[{\"name\":\"x\",\"main\":\"\"}]},{\"name\":\"c\"}]");

		assertEquals(List.of("b", "c"), names(CodeTemplateJson.withoutSame(mine, base)));
		assertTrue(CodeTemplateJson.sameGroup(base.get(0), mine.get(0)));
		assertFalse(CodeTemplateJson.sameGroup(base.get(1), mine.get(1)));
		// 보기 방식이 다르면 다른 메뉴다
		ArrayNode dialog = CodeTemplateJson.parse("[{\"name\":\"a\",\"templateInfos\":[{\"name\":\"t\",\"viewMode\":\"dialog\",\"main\":\"line1\\nline2\"}]}]");
		assertFalse(CodeTemplateJson.sameGroup(base.get(0), dialog.get(0)));
	}
}
