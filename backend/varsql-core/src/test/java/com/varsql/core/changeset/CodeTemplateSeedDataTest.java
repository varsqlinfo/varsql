package com.varsql.core.changeset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.File;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.sql.Types;

import org.junit.jupiter.api.Test;

import com.daracl.common.io.RESOURCE_TYPE;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.configuration.PreferencesDataFactory;

/**
 * 코드 생성 템플릿의 기본 데이터(config/db/data/table/VTCODE_TEMPLATE*.json)가
 * 기본 템플릿(preferences/contextmenu/contextMenu.xml)과 같은지 본다.
 *
 * <p>기본 데이터는 처음 설치할 때 공통(SYSTEM) 템플릿으로 들어가고,
 * contextMenu.xml 은 공통 템플릿을 모두 지웠을 때("기본값으로") 쓰인다. 둘이 다르면 설치 직후와 되돌린 뒤의 모양이 달라진다.
 *
 * <p>contextMenu.xml 을 고쳤으면 환경 변수 VARSQL_WRITE_SEED=1 로 이 테스트를 돌려 데이터 파일을 다시 만든다.
 * 이미 설치된 DB 에는 다시 들어가지 않는다(파일 이름으로 한 번만 적용).
 */
class CodeTemplateSeedDataTest {

	private static final String MENU_KEY = "main.contextmenu.serviceobject";
	private static final String SEED_USER = "$SYSTEM$";
	/** 다른 기본 데이터(VTAI_PROMPT)와 같은 값 */
	private static final long SEED_TIME = 1798000000000L;
	private static final String DATA_DIR = "config/db/data/table/";

	private final ObjectMapper mapper = new ObjectMapper();

	@Test
	void seedDataEqualsDefaultTemplates() throws Exception {
		JsonNode groups = mapper.readTree(PreferencesDataFactory.getInstance().getDefaultValue(MENU_KEY));
		assertTrue(groups.isArray() && groups.size() > 0, "default templates");

		ObjectNode groupFile = file("VTCODE_TEMPLATE_GROUP", new Object[][] {
				{ "GROUP_ID", Types.VARCHAR }, { "SCOPE_TYPE", Types.VARCHAR }, { "VCONNID", Types.VARCHAR }, { "VIEWID", Types.VARCHAR },
				{ "GROUP_NAME", Types.VARCHAR }, { "SORT_ORDER", Types.INTEGER }, { "EXTRA_INFO", Types.CLOB },
				{ "REG_ID", Types.VARCHAR }, { "REG_DT", Types.TIMESTAMP }, { "UPD_ID", Types.VARCHAR }, { "UPD_DT", Types.TIMESTAMP } });
		ObjectNode templateFile = file("VTCODE_TEMPLATE", new Object[][] {
				{ "TEMPLATE_ID", Types.VARCHAR }, { "GROUP_ID", Types.VARCHAR }, { "TEMPLATE_NAME", Types.VARCHAR }, { "VIEW_MODE", Types.VARCHAR },
				{ "TEMPLATE_CONT", Types.CLOB }, { "EXTRA_INFO", Types.CLOB }, { "SORT_ORDER", Types.INTEGER },
				{ "REG_ID", Types.VARCHAR }, { "REG_DT", Types.TIMESTAMP }, { "UPD_ID", Types.VARCHAR }, { "UPD_DT", Types.TIMESTAMP } });

		for (int g = 0; g < groups.size(); g++) {
			JsonNode group = groups.get(g);
			// 기본 키는 고정 값이다. 다시 넣어도(기본 키가 같으면 건너뛴다) 행이 늘지 않는다
			String groupId = String.format("codeTemplateGroup%02d", g + 1);
			ObjectNode groupRow = ((ArrayNode) groupFile.get("items")).addObject();
			groupRow.put("A", groupId).put("B", "SYSTEM").putNull("C").putNull("D");
			groupRow.put("E", group.path("name").asText()).put("F", g).putNull("G");
			groupRow.put("H", SEED_USER).put("I", SEED_TIME).put("J", SEED_USER).put("K", SEED_TIME);

			JsonNode templates = group.path("templateInfos");
			for (int t = 0; t < templates.size(); t++) {
				JsonNode template = templates.get(t);
				ObjectNode row = ((ArrayNode) templateFile.get("items")).addObject();
				row.put("A", String.format("codeTemplate%02d%02d", g + 1, t + 1)).put("B", groupId);
				row.put("C", template.path("name").asText()).put("D", "dialog".equals(template.path("viewMode").asText()) ? "dialog" : "editor");
				row.put("E", template.path("main").asText()).putNull("F").put("G", t);
				row.put("H", SEED_USER).put("I", SEED_TIME).put("J", SEED_USER).put("K", SEED_TIME);
			}
		}

		if ("1".equals(System.getenv("VARSQL_WRITE_SEED"))) {
			File dir = new File("src/main/resources/" + DATA_DIR);
			assertTrue(dir.isDirectory(), "run in varsql-core : " + dir.getAbsolutePath());
			write(new File(dir, "VTCODE_TEMPLATE_GROUP.json"), groupFile);
			write(new File(dir, "VTCODE_TEMPLATE.json"), templateFile);
			return;
		}

		assertEquals(groupFile, read("VTCODE_TEMPLATE_GROUP.json"), "VTCODE_TEMPLATE_GROUP.json 이 contextMenu.xml 과 다르다(VARSQL_WRITE_SEED=1 로 다시 만든다)");
		assertEquals(templateFile, read("VTCODE_TEMPLATE.json"), "VTCODE_TEMPLATE.json 이 contextMenu.xml 과 다르다(VARSQL_WRITE_SEED=1 로 다시 만든다)");
	}

	private ObjectNode file(String tableName, Object[][] columns) {
		ObjectNode root = mapper.createObjectNode();
		ObjectNode exportInfo = root.putObject("metadata").putObject("exportInfo");
		exportInfo.put("tableName", tableName);
		ArrayNode columnNodes = exportInfo.putArray("columns");
		for (int i = 0; i < columns.length; i++) {
			int typeCode = (Integer) columns[i][1];
			ObjectNode column = columnNodes.addObject();
			column.put("name", (String) columns[i][0]).put("alias", String.valueOf((char) ('A' + i)));
			column.put("type", typeCode == Types.CLOB ? "CHARACTER LARGE OBJECT" : typeCode == Types.INTEGER ? "INTEGER" : typeCode == Types.TIMESTAMP ? "TIMESTAMP" : "CHARACTER VARYING");
			column.put("typeCode", typeCode).put("number", typeCode == Types.INTEGER).put("lob", typeCode == Types.CLOB);
		}
		root.putArray("items");
		return root;
	}

	private JsonNode read(String fileName) throws Exception {
		try (InputStream is = ResourceUtils.getResource(RESOURCE_TYPE.CLASSPATH.getPath(DATA_DIR + fileName)).getInputStream()) {
			return mapper.readTree(is);
		}
	}

	private void write(File file, JsonNode node) throws Exception {
		Files.write(file.toPath(), (mapper.writerWithDefaultPrettyPrinter().writeValueAsString(node).replace("\r\n", "\n") + "\n").getBytes(StandardCharsets.UTF_8));
	}
}
