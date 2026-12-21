package com.varsql.core.common;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.common.TemplateFactory.TextTemplate;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.daracl.common.app.beans.DataMap;

class TemplateFactoryTest {

	private final TemplateFactory factory = TemplateFactory.getInstance();

	@Test
	void getInstanceReturnsSingleton() {
		assertSame(TemplateFactory.getInstance(), TemplateFactory.getInstance());
	}

	@Test
	void renderSubstitutesSimpleVariable() {
		Map<String, Object> param = new HashMap<>();
		param.put("name", "world");
		assertEquals("hello world", factory.render("hello ${name}", param));
	}

	@Test
	void valuesAreNotHtmlEscaped() {
		Map<String, Object> param = new HashMap<>();
		param.put("v", "'a' <b> & \"c\"");
		assertEquals("'a' <b> & \"c\"", factory.render("${v}", param));
	}

	@Test
	void missingOrNullVariableRendersEmpty() {
		Map<String, Object> param = new HashMap<>();
		param.put("nul", null);
		assertEquals("[][]", factory.render("[${nul}][${undefinedName}]", param));
		assertEquals("F", factory.render("$$ if (undefinedName.child) {\nT\n$$ } else {\nF\n$$ }", param).trim());
	}

	@Test
	void hashBraceIsLiteralWhenEscaped() {
		// SQL 바인드 자리(#{startRow})는 \#{ 로 써야 그대로 남는다
		assertEquals("LIMIT #{pageSize}", factory.render("LIMIT \\#{pageSize}", new HashMap<>()));
	}

	@Test
	void scriptLinesLoopAndCondition() {
		Map<String, Object> param = new HashMap<>();
		param.put("cols", List.of("A", "B", "C"));
		String tpl = String.join("\n",
			"(",
			"$$ var i = 0;",
			"$$ for (var c : cols) {",
			"${h:addChar(i, '', ',')}${c}",
			"$$ i = i + 1; }",
			")");
		assertEquals("(\nA\n,B\n,C\n)", factory.render(tpl, param));
	}

	@Test
	void beanParamPropertiesAreVariables() {
		DDLCreateOption opt = new DDLCreateOption();
		opt.setAddDropClause(true);
		DDLTemplateParam param = DDLTemplateParam.builder().objectName("T1").ddlOpt(opt).build();
		String tpl = "$$ if (ddlOpt.addDropClause) {\nDROP ${objectName}\n$$ }\nCREATE ${objectName}";
		assertEquals("DROP T1\nCREATE T1", factory.render(tpl, param));
	}

	@Test
	void dataMapPropertiesAreReadable() {
		DataMap<String, Object> item = new DataMap<>();
		item.put("columnName", "COL1");
		Map<String, Object> param = new HashMap<>();
		param.put("items", List.of(item));
		assertEquals("COL1", factory.render("${items[0].columnName}", param));
	}

	@Test
	void helperFunctions() {
		Map<String, Object> param = new HashMap<>();
		param.put("blank", " ");
		param.put("pw", "a<&>'\"");
		assertEquals("true false", factory.render("${h:isEmpty(blank)} ${h:isNotEmpty(blank)}", param));
		assertEquals("a&lt;&amp;&gt;&apos;&quot;", factory.render("${h:xml(pw)}", param));
		// SQL 문자열 리터럴 : 작은따옴표를 두 번 쓴다
		param.put("comment", "등록일 'x'");
		assertEquals("IS '등록일 ''x'''", factory.render("IS '${h:sqlStr(comment)}'", param));
		assertEquals("IS ''", factory.render("IS '${h:sqlStr(nothing)}'", param));
	}

	@Test
	void notAllowedClassPropertyIsError() {
		// 허용하지 않은 클래스(java.io.File 등)의 프로퍼티 / 메소드는 쓸 수 없다
		Map<String, Object> param = new HashMap<>();
		param.put("f", new java.io.File("x"));
		assertThrows(VarsqlRuntimeException.class, () -> factory.render("${f.absolutePath}", param));
	}

	@Test
	void compileInlineProducesReusableTemplate() {
		TextTemplate template = factory.compileInline("hi ${name}");
		assertEquals("hi again", template.apply(Map.of("name", "again")));
		assertEquals("hi there", template.apply(Map.of("name", "there")));
	}

	@Test
	void compileErrorIsVarsqlRuntimeException() {
		assertThrows(VarsqlRuntimeException.class, () -> factory.compileInline("${ a + }"));
	}
}
