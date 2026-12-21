package com.varsql.core.sql.template;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import org.junit.jupiter.api.Test;

import com.varsql.core.common.TemplateFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ColumnInfo;
import com.varsql.core.db.valueobject.CommentInfo;
import com.varsql.core.db.valueobject.ConstraintInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.sql.CommentType;
import com.varsql.core.sql.ConstraintType;
import com.varsql.core.sql.DDLTemplateCode;
import com.varsql.core.sql.SQLTemplateCode;
import com.varsql.core.sql.TemplateEnum;

/**
 * DB 별 DDL / SQL 템플릿과 설정 파일(db.xml) 템플릿의 출력 회귀 테스트.
 * 모든 DB x 템플릿 x 입력 조합의 출력을 기대 파일(db/template/template-output.txt)과 비교한다.
 *
 * <pre>
 * 템플릿을 일부러 바꿨으면 기대 파일을 다시 만들고 차이를 검토한 뒤 함께 커밋한다.
 *   TEMPLATE_SNAPSHOT_OUT={varsql-core}/src/test/resources/db/template/template-output.txt ./gradlew :varsql-core:test --tests "*TemplateSnapshotTest"
 * </pre>
 */
class TemplateSnapshotTest {

	private static final String EXPECTED = "/db/template/template-output.txt";

	@Test
	void outputsMatchExpected() throws IOException {
		String actual = TemplateSnapshot.render();
		String out = System.getenv("TEMPLATE_SNAPSHOT_OUT");
		if (out != null) {
			Files.writeString(Path.of(out), actual, StandardCharsets.UTF_8);
			return;
		}
		String expected;
		try (var in = TemplateSnapshotTest.class.getResourceAsStream(EXPECTED)) {
			assertNotNull(in, "expected file not found : " + EXPECTED);
			expected = new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
		}
		// 다른 부분을 블록 단위로 보여준다
		Map<String, String> expectedBlocks = blocks(expected);
		Map<String, String> actualBlocks = blocks(actual);
		assertEquals(expectedBlocks.keySet(), actualBlocks.keySet(), "template cases");
		expectedBlocks.forEach((key, value) -> assertEquals(value, actualBlocks.get(key), key));
	}

	private static Map<String, String> blocks(String text) {
		Map<String, String> map = new LinkedHashMap<>();
		String key = null;
		StringBuilder sb = new StringBuilder();
		for (String line : text.split("\n", -1)) {
			if (line.startsWith("### ")) {
				if (key != null) {
					map.put(key, sb.toString());
				}
				key = line.substring(4);
				sb.setLength(0);
			} else {
				sb.append(line).append('\n');
			}
		}
		if (key != null) {
			map.put(key, sb.toString());
		}
		return map;
	}

	/** 모든 DB x 템플릿 x 입력 조합의 출력 */
	static final class TemplateSnapshot {

		static String render() {
			StringBuilder sb = new StringBuilder();
			for (DBVenderType db : DBVenderType.values()) {
				for (Class<?> cls : DDLTemplateCode.class.getDeclaredClasses()) {
					for (Object code : cls.getEnumConstants()) {
						TemplateEnum te = (TemplateEnum) code;
						for (Map.Entry<String, Supplier<Object>> fx : ddlFixtures(db, cls.getSimpleName(), ((Enum<?>) code).name()).entrySet()) {
							sb.append("### ").append(db.name()).append(" | ").append(te.getTemplateId()).append(" | ").append(fx.getKey()).append('\n');
							sb.append(call(() -> DDLTemplateFactory.getInstance().render(db, te, fx.getValue().get()))).append('\n');
						}
					}
				}
				for (SQLTemplateCode.TABLE code : SQLTemplateCode.TABLE.values()) {
					for (Map.Entry<String, Supplier<Object>> fx : sqlFixtures().entrySet()) {
						sb.append("### ").append(db.name()).append(" | sql.").append(code.getTemplateId()).append(" | ").append(fx.getKey()).append('\n');
						sb.append(call(() -> SQLTemplateFactory.getInstance().sqlRender(db, code, fx.getValue().get()))).append('\n');
					}
				}
			}
			sb.append("### db.xml\n");
			sb.append(call(() -> {
				String xml = new String(TemplateSnapshotTest.class.getResourceAsStream("/config/db.xml").readAllBytes(), StandardCharsets.UTF_8);
				Map<String, Object> p = new HashMap<>();
				p.put("type", "h2");
				p.put("driverClass", "org.h2.Driver");
				p.put("url", "jdbc:h2:file:C:/x/db;AUTO_SERVER=TRUE");
				p.put("username", "sa");
				p.put("pw", "pw<1>&'2\"");
				return TemplateFactory.getInstance().render(xml, p);
			})).append('\n');
			return sb.toString();
		}

		interface Call {
			String run() throws Exception;
		}

		static String call(Call c) {
			try {
				return c.run();
			} catch (Throwable e) {
				return "ERROR " + e.getClass().getSimpleName();
			}
		}

		static Map<String, Supplier<Object>> sqlFixtures() {
			Map<String, Supplier<Object>> m = new LinkedHashMap<>();
			m.put("sort", () -> sqlParam(true));
			m.put("nosort", () -> sqlParam(false));
			return m;
		}

		static Object sqlParam(boolean sort) {
			Map<String, Object> p = new HashMap<>();
			p.put("objectName", "TB_SQL");
			p.put("selectQuery", "select * from TB_SQL where a = 'x' and b < 3");
			if (sort) {
				p.put("sortColumn", "A ,B");
			}
			p.put("columnList", columns());
			return p;
		}

		static Map<String, Supplier<Object>> ddlFixtures(DBVenderType db, String type, String code) {
			Map<String, Supplier<Object>> m = new LinkedHashMap<>();
			String dbType = db.getDbVenderName();
			switch (type) {
				case "TABLE" -> {
					if ("create".equals(code) || "createConversion".equals(code) || "constraintKey".equals(code)) {
						m.put("table-full", () -> tableParam(dbType, true, "ALTER TABLE TB_USER ADD X;", true));
						m.put("table-nodrop", () -> tableParam(dbType, false, "", false));
						m.put("table-nullopt", () -> {
							DDLTemplateParam p = tableParam(dbType, true, null, false);
							p.setDdlOpt(null);
							return p;
						});
					} else {
						m.put("map-notnull", () -> alterParam(true));
						m.put("map-null", () -> alterParam(false));
					}
				}
				case "VIEW" -> {
					m.put("view", () -> {
						DDLTemplateParam p = base(dbType, true);
						p.setSourceText("select A, B from TB_USER");
						p.setItem(Map.of("header", "A, B", "body", "select A, B from TB_USER where A < 1"));
						p.setCommentsList(comments());
						return p;
					});
					m.put("view-nodrop", () -> {
						DDLTemplateParam p = base(dbType, false);
						p.setSourceText("select 1");
						p.setItem(Map.of("header", "A", "body", "select 1"));
						return p;
					});
				}
				case "INDEX" -> {
					m.put("index-items", () -> indexParam(dbType, "", true));
					m.put("index-source", () -> indexParam(dbType, "CREATE INDEX IDX_A ON TB_USER (A)", false));
					m.put("index-nullsource", () -> indexParam(dbType, null, true));
				}
				case "SEQUENCE" -> {
					m.put("seq-cycle", () -> seqParam(dbType, "YES"));
					m.put("seq-nocycle", () -> seqParam(dbType, "NO"));
				}
				default -> {
					m.put("source", () -> routineParam(dbType, true));
					m.put("source-nodrop", () -> routineParam(dbType, false));
				}
			}
			return m;
		}

		static DDLTemplateParam base(String dbType, boolean drop) {
			DDLCreateOption opt = new DDLCreateOption();
			opt.setAddDropClause(drop);
			return DDLTemplateParam.builder().dbType(dbType).schema("PUBLIC").objectName("TB_USER").ddlOpt(opt).build();
		}

		static List<ColumnInfo> columns() {
			List<ColumnInfo> list = new ArrayList<>();
			list.add(column("ID", "NUMBER", 10, "N", null, "아이디"));
			list.add(column("NAME", "VARCHAR", 100, "Y", "'abc'", ""));
			list.add(column("REG_DT", "TIMESTAMP", -1, "Y", null, "등록일 'x'"));
			return list;
		}

		static ColumnInfo column(String name, String typeName, int len, String nullable, String def, String comment) {
			ColumnInfo ci = new ColumnInfo();
			ci.setName(name);
			ci.setTypeName(typeName);
			if (len > 0) {
				ci.setLength(new BigDecimal(len));
			}
			ci.setNullable(nullable);
			ci.setDefaultVal(def);
			ci.setComment(comment);
			return ci;
		}

		static List<CommentInfo> comments() {
			List<ColumnInfo> cols = columns();
			List<CommentInfo> list = new ArrayList<>();
			list.add(CommentInfo.builder().type(CommentType.TABLE.getType()).name("TB_USER").comment("사용자 테이블").build());
			list.add(CommentInfo.builder().type(CommentType.COLUMN.getType()).name("ID").item(cols.get(0)).comment("아이디").build());
			list.add(CommentInfo.builder().type(CommentType.COLUMN.getType()).name("REG_DT").item(cols.get(2)).comment("등록일 'x'").build());
			return list;
		}

		static DDLTemplateParam tableParam(String dbType, boolean drop, String sourceText, boolean keys) {
			DDLTemplateParam p = base(dbType, drop);
			p.setSourceText(sourceText);
			p.setColumnList(columns());
			p.setCommentsList(comments());
			List<ConstraintInfo> keyList = new ArrayList<>();
			if (keys) {
				keyList.add(ConstraintInfo.builder().type(ConstraintType.PRIMARY.getType()).constraintName("TB_USER_PK").columnName("ID").ascOrDesc("A").build());
				keyList.add(ConstraintInfo.builder().type(ConstraintType.PRIMARY.getType()).constraintName("TB_USER_PK").columnName("NAME").ascOrDesc("A").build());
				keyList.add(ConstraintInfo.builder().type(ConstraintType.UNIQUE.getType()).constraintName("TB_USER_UQ").columnName("NAME").ascOrDesc("A").build());
				keyList.add(ConstraintInfo.builder().type(ConstraintType.FOREIGN.getType()).constraintName("TB_USER_FK").columnName("ID").referencedTableName("TB_DEPT").referencedColumnName("DEPT_ID").build());
				keyList.add(ConstraintInfo.builder().type(ConstraintType.FOREIGN.getType()).constraintName("TB_USER_FK").columnName("NAME").referencedTableName("TB_DEPT").referencedColumnName("DEPT_NM").build());
			}
			p.setKeyList(keyList);
			return p;
		}

		static Map<String, Object> alterParam(boolean notNull) {
			Map<String, Object> p = new HashMap<>();
			p.put("TABLE_NAME", "TB_USER");
			p.put("NEW_TABLE_NAME", "TB_USER2");
			p.put("COLUMN_NAME", "NAME");
			p.put("NEW_COLUMN_NAME", "NAME2");
			p.put("TYPE_NAME", "VARCHAR(100)");
			p.put("DEFAULT_VALUE", "'abc'");
			p.put("comment", "이름 'x'");
			p.put("name", "TB_USER");
			p.put("columnList", List.of(Map.of("COLUMN_NAME", "A"), Map.of("COLUMN_NAME", "B")));
			p.put("ddlOption", Map.of("isNotNull", notNull));
			return p;
		}

		static DDLTemplateParam indexParam(String dbType, String sourceText, boolean unique) {
			DDLTemplateParam p = base(dbType, true);
			p.setObjectName("IDX_USER");
			p.setSourceText(sourceText);
			List<Map<String, Object>> items = new ArrayList<>();
			items.add(indexItem("A", "ASC", unique));
			items.add(indexItem("B", "DESC", unique));
			p.setItems(items);
			return p;
		}

		static Map<String, Object> indexItem(String col, String ascDesc, boolean unique) {
			Map<String, Object> m = new HashMap<>();
			m.put("objectName", "IDX_USER");
			m.put("tableName", "TB_USER");
			m.put("columnName", col);
			m.put("ascOrDesc", ascDesc);
			m.put("type", unique ? "UQ" : "IDX");
			m.put("INDEX_TYPE", "B".equals(col) ? "FUNCTION" : "NORMAL");
			m.put("COLUMN_EXPRESSION", "UPPER(B)");
			m.put("LOGGING", "YES");
			m.put("TABLESPACE_NAME", "USERS");
			m.put("INI_TRANS", 10);
			m.put("MAX_TRANS", 255);
			m.put("INITIAL_EXTENT", 65536);
			m.put("MIN_EXTENTS", 1);
			m.put("MAX_EXTENTS", 2147483645);
			m.put("PCT_INCREASE", 0);
			m.put("BUFFER_POOL", "DEFAULT");
			return m;
		}

		static DDLTemplateParam seqParam(String dbType, String cycle) {
			DDLTemplateParam p = base(dbType, true);
			p.setObjectName("SEQ_USER");
			Map<String, Object> item = new HashMap<>();
			item.put("increment", 1);
			item.put("minValue", 1);
			item.put("maxValue", 99999);
			item.put("startValue", 5);
			item.put("cycleOption", cycle);
			p.setItem(item);
			return p;
		}

		static DDLTemplateParam routineParam(String dbType, boolean drop) {
			DDLTemplateParam p = base(dbType, drop);
			p.setObjectName("FN_USER");
			p.setSourceText("FUNCTION FN_USER RETURN NUMBER IS BEGIN RETURN 1 < 2; END;");
			Map<String, Object> item = new HashMap<>();
			item.put("package", "PACKAGE PK_USER IS END;");
			item.put("packageBody", "PACKAGE BODY PK_USER IS END;");
			item.put("lang", "JAVA");
			item.put("source", "Cls.fn(int) return int");
			item.put("returnType", "INTEGER");
			p.setItem(item);
			List<Map<String, Object>> items = new ArrayList<>();
			items.add(Map.of("name", "A", "typeName", "INTEGER", "returnType", "INTEGER"));
			items.add(Map.of("name", "", "typeName", "", "returnType", "INTEGER"));
			items.add(Map.of("name", "B", "typeName", "STRING", "returnType", "INTEGER"));
			p.setItems(items);
			return p;
		}
	}
}
