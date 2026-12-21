package com.varsql.core.common.template;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.configuration.PreferencesDataFactory;
import com.varsql.core.exception.VarsqlRuntimeException;

/** 사용자 템플릿(JEXL) : 기본 템플릿 결과와 실행 제한 */
class UserTemplateFactoryTest {

	private static final UserTemplateFactory FACTORY = UserTemplateFactory.getInstance();

	private static Map<String, Object> column(String name, String typeName, int typeCode, String constraints, String comment) {
		Map<String, Object> column = new LinkedHashMap<>();
		column.put("name", name);
		column.put("typeName", typeName);
		column.put("typeCode", typeCode);
		column.put("constraints", constraints);
		column.put("comment", comment);
		return column;
	}

	private static Map<String, Object> tableData() {
		List<Map<String, Object>> columns = new ArrayList<>();
		columns.add(column("USER_ID", "VARCHAR", 12, "PK", "아이디"));
		columns.add(column("USER_NM", "VARCHAR", 12, "", "이름"));
		columns.add(column("AGE", "INTEGER", 4, "", null));
		columns.add(column("REG_DT", "TIMESTAMP", 93, "", "등록일"));
		return Map.of("table", Map.of("name", "TB_USER", "remarks", "사용자"), "columns", columns);
	}

	private static String render(String template, Map<String, ?> data) {
		return FACTORY.render(template, data).strip();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, String> defaultSourceTemplates() throws Exception {
		String json = PreferencesDataFactory.getInstance().getDefaultValue("main.contextmenu.serviceobject");
		Object parsed = new ObjectMapper().readValue(json, Object.class);
		List<Map<String, Object>> groups = parsed instanceof List<?> list ? (List<Map<String, Object>>) list : (List<Map<String, Object>>) ((Map<String, Object>) parsed).get("items");
		Map<String, String> result = new LinkedHashMap<>();
		for (Map<String, Object> group : groups) {
			for (Map<String, Object> info : (List<Map<String, Object>>) group.get("templateInfos")) {
				result.put(String.valueOf(info.get("name")), String.valueOf(info.get("main")));
			}
		}
		return result;
	}

	@Test
	void defaultSourceTemplatesRender() throws Exception {
		Map<String, String> templates = defaultSourceTemplates();
		assertEquals(12, templates.size(), templates.keySet().toString());

		assertEquals("select * from TB_USER\nwhere USER_ID = #{userId}\n  and USER_NM = #{userNm}\n  and AGE = #{age}\n  and REG_DT = #{regDt}\n;",
				render(templates.get("selectWhere"), tableData()));
		assertEquals("insert into TB_USER (USER_ID, USER_NM, AGE, REG_DT)\nvalues (#{USER_ID}, #{USER_NM}, #{AGE}, #{REG_DT});",
				render(templates.get("insert"), tableData()));
		assertEquals("values (#{userId}, #{userNm}, #{age}, #{regDt});",
				render(templates.get("insertCamelcase"), tableData()).split("\n")[1]);
		assertEquals("update TB_USER\nset\n\tUSER_NM = #{userNm}\n\t, AGE = #{age}\n\t, REG_DT = #{regDt}\nwhere USER_ID = #{userId}\n;",
				render(templates.get("updateCamelcase"), tableData()));
		assertEquals("delete from TB_USER\nwhere USER_ID = #{USER_ID}\n;", render(templates.get("delete"), tableData()));

		String bean = render(templates.get("java_bean"), tableData());
		assertTrue(bean.startsWith("public class TbUser {"), bean);
		assertTrue(bean.contains("\tprivate String userId; // 아이디\n"), bean);
		assertTrue(bean.contains("\tprivate int age;\n"), bean);
		assertTrue(bean.contains("public void setUserNm(String userNm) {"), bean);
		assertFalse(bean.contains("regDt"), "REG_DT 는 뺀다 : " + bean);

		String jpa = render(templates.get("java_jpa"), tableData());
		assertTrue(jpa.contains("\t@Id\n\t@Column(name = \"USER_ID\")"), jpa);
		assertTrue(jpa.contains("\t\tString userId,\n\t\tString userNm,\n\t\tint age\n\t) {"), jpa);
		assertTrue(jpa.contains("public final static String USER_NM = \"userNm\";"), jpa);

		assertEquals("{\n\tuserId: '',\n\tuserNm: '',\n\tage: ''\n}", render(templates.get("json"), tableData()));

		// 모든 기본 템플릿이 오류 없이 돈다
		for (Map.Entry<String, String> entry : templates.entrySet()) {
			assertFalse(render(entry.getValue(), tableData()).isBlank(), entry.getKey());
		}
	}

	@Test
	void defaultConvertTemplatesRender() throws Exception {
		String json = PreferencesDataFactory.getInstance().getDefaultValue("main.converttext.sqleditor");
		List<Map<String, Object>> list = new ObjectMapper().readValue(json, new TypeReference<List<Map<String, Object>>>() {});
		Map<String, String> templates = new LinkedHashMap<>();
		list.forEach(item -> templates.put(String.valueOf(item.get("key")), String.valueOf(item.get("code"))));

		Map<String, Object> data = Map.of("datas", List.of(Map.of("text", "a"), Map.of("text", "b")), "items", List.of("a", "b"));
		assertEquals("'a'\n,'b'", render(templates.get("single"), data));
		assertEquals("\"a\"\n,\"b\"", render(templates.get("double"), data));
		assertEquals("var strArr = [];\nstrArr.push(' a ');\nstrArr.push(' b ');", render(templates.get("javascript"), data));
		assertEquals("StringBuilder sb = new StringBuilder();\nsb.append(\" a \");\nsb.append(\" b \");", render(templates.get("java"), data));
		assertEquals("'a'\n,'b'", render(templates.get("direct"), data));
	}

	@Test
	void helpers() {
		assertEquals("userName UserName #{userName} a, b O''Neil", render("${h:camelCase('USER_NAME')} ${h:pascalCase('user_name')} ${h:bind(h:camelCase('USER_NAME'))} ${h:join(['a', 'b'], ', ')} ${h:sqlStr(\"O'Neil\")}", Map.of()));
		assertEquals("String BigDecimal Object", render("${h:javaType({'typeCode': 12})} ${h:javaType({'typeName': 'NUMBER(10)'})} ${h:javaType({})}", Map.of()));
		assertEquals("in ('a', 'b''c')", render("in (${h:join(h:quote(items), ', ')})", Map.of("items", List.of("a", "b'c"))));
		// 데이터 값의 ${} 는 실행하지 않는다
		assertEquals("${1 + 1} #{a}", render("${v} \\#{a}", Map.of("v", "${1 + 1}")));
		// 없는 변수는 빈 값
		assertEquals("[]", render("[${nothing}]", Map.of()));
	}

	@Test
	void syntaxErrorHasLocation() {
		VarsqlRuntimeException e = assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("a\n${h:camelCase(}", Map.of()));
		// 화면에 보여 줄 메시지(getErrorMessage). 위치(줄 / 열)는 식 안의 위치다
		assertTrue(e.getErrorMessage().matches("문법 오류 \\(\\d+줄 \\d+열\\) : .+"), e.getErrorMessage());
	}

	@Test
	void sandboxBlocksJavaAccess() {
		// 객체 생성(new) 금지
		assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("${new('java.io.File', 'x')}", Map.of()));
		// 리플렉션 금지(결과 없음 또는 오류)
		String forName;
		try {
			forName = FACTORY.render("${''.getClass().forName('java.lang.Runtime')}", Map.of());
		} catch (VarsqlRuntimeException e) {
			forName = "";
		}
		assertEquals("", forName.strip());
		// getClass 금지
		assertEquals("", FACTORY.render("${''.getClass().getName()}", Map.of()).strip());
		// 끝없는 재귀는 오류로 끝난다(서버는 계속 동작한다)
		VarsqlRuntimeException recursion = assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("$$ var f = function(x) { f(x) };\n${f(1)}", Map.of()));
		assertTrue(recursion.getErrorMessage().contains("stack overflow"), recursion.getErrorMessage());
	}

	@Test
	void runawayTemplatesAreStopped() {
		long start = System.currentTimeMillis();
		VarsqlRuntimeException loop = assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("$$ while (true) { }\n", Map.of()));
		assertTrue(loop.getMessage().contains("실행 시간"), loop.getMessage());
		// 화면 문구는 서버가 이 키(nl/messages)와 인자로 요청 언어에 맞춰 만든다
		assertEquals("template.error.timeout", loop.getMessageKey());
		assertEquals(UserTemplateFactory.TIMEOUT_MILLIS / 1000, loop.getMessageArgs()[0]);
		assertTrue(System.currentTimeMillis() - start < UserTemplateFactory.TIMEOUT_MILLIS + 3000);

		VarsqlRuntimeException output = assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("$$ while (true) {\naaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n$$ }\n", Map.of()));
		assertTrue(output.getMessage().contains("결과가 너무"), output.getMessage());

		VarsqlRuntimeException concat = assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render("$$ var s = 'a'; while (true) { s = s + s; }\n", Map.of()));
		assertTrue(concat.getMessage().contains("너무 깁니다"), concat.getMessage());
		assertEquals("template.error.output.too.long", concat.getMessageKey());

		String longTemplate = "a".repeat(UserTemplateFactory.MAX_TEMPLATE_LENGTH + 1);
		assertThrows(VarsqlRuntimeException.class, () -> FACTORY.render(longTemplate, Map.of()));

		// 막힌 뒤에도 다음 실행은 된다
		assertEquals("ok", render("${'ok'}", Map.of()));
	}
}
