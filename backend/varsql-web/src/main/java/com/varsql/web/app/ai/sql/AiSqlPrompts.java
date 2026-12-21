package com.varsql.web.app.ai.sql;

import java.util.List;

/**
 * AI SQL 프롬프트. 모델은 JSON 객체 하나만 답한다.
 */
public final class AiSqlPrompts {

	/** 프롬프트에 넣는 컬럼 수 상한(테이블 하나) */
	private static final int MAX_COLUMNS = 200;

	private AiSqlPrompts() {
	}

	/** 1차 : 필요한 테이블 고르기 */
	public static String tableSelectionSystem(String dialect, int maxTables) {
		return "You select the database tables needed to answer a request about SQL.\n"
				+ "Database : " + dialect + "\n"
				+ "Rules:\n"
				+ "- Choose only from the given table list. Use the exact names.\n"
				+ "- Choose at most " + maxTables + " tables. Prefer fewer.\n"
				+ "- Answer with one JSON object only, no markdown : {\"tables\":[\"NAME\", ...]}\n"
				+ "- If no table fits, answer {\"tables\":[]}.";
	}

	public static String tableSelectionUser(List<AiSchemaReader.Table> tables, String history, String question, String currentSql) {
		StringBuilder sb = new StringBuilder();
		sb.append("Tables (name : description):\n");
		for (AiSchemaReader.Table table : tables) {
			sb.append("- ").append(table.name);
			if (hasText(table.remarks)) {
				sb.append(" : ").append(oneLine(table.remarks, 120));
			}
			sb.append('\n');
		}
		appendBlock(sb, "Previous conversation", history);
		appendBlock(sb, "Current SQL", currentSql);
		sb.append("\nRequest:\n").append(question).append('\n');
		return sb.toString();
	}

	/** 2차 : SQL 만들기 */
	public static String generationSystem(String dialect, String kind, boolean selectionOnly) {
		StringBuilder sb = new StringBuilder();
		sb.append("You are a SQL assistant inside a SQL editor.\n");
		sb.append("Database : ").append(dialect).append(". Write SQL that runs on this database.\n");
		sb.append("Rules:\n");
		sb.append("- Use only the tables and columns in the given schema. Never invent names.\n");
		sb.append("- If a table you need is not in the schema but may exist, answer status NEED_MORE_SCHEMA and list the names in missingTables.\n");
		sb.append("- If the request is too unclear to write SQL, answer status NEED_CLARIFICATION and put one short question in question.\n");
		sb.append("- If the request cannot be done with SQL, answer status FAILED and say why in explanation.\n");
		sb.append("- Write values the user gave as literals. Use a parameter only when the user asks for one, written as #{name}, and list it in parameters.\n");
		sb.append("- Do not add a trailing semicolon for a single statement. Format the SQL on several lines.\n");
		sb.append("- Write explanation, question and warnings in the language of the request. Keep explanation to one or two sentences.\n");
		if ("fix".equals(kind)) {
			sb.append("- The task is to fix the SQL so that the given error no longer occurs. Change as little as possible.\n");
		} else if ("refine".equals(kind)) {
			sb.append("- The task is to modify the current SQL as requested. Keep the parts that were not asked to change.\n");
		}
		if (selectionOnly) {
			sb.append("- Only the selected part of the current SQL may change. Put the full replacement for the selected part in selectionSql, and leave sql empty.\n");
		}
		sb.append("Answer with one JSON object only, no markdown:\n");
		sb.append("{\"status\":\"SUCCESS|NEED_MORE_SCHEMA|NEED_CLARIFICATION|FAILED\",\"sql\":\"\",\"selectionSql\":\"\",\"explanation\":\"\",");
		sb.append("\"usedTables\":[],\"missingTables\":[],\"parameters\":[{\"name\":\"\",\"description\":\"\"}],\"warnings\":[],\"question\":\"\"}");
		return sb.toString();
	}

	public static String generationUser(List<AiSchemaReader.Table> tables, String history, String question, String currentSql, String selectedSql,
			String errorMessage) {
		StringBuilder sb = new StringBuilder();
		sb.append("Schema:\n");
		if (tables.isEmpty()) {
			sb.append("(no table information)\n");
		}
		for (AiSchemaReader.Table table : tables) {
			sb.append("view".equals(table.type) ? "VIEW " : "TABLE ").append(table.name);
			if (hasText(table.remarks)) {
				sb.append(" -- ").append(oneLine(table.remarks, 120));
			}
			sb.append('\n');
			int count = 0;
			for (AiSchemaReader.Column column : table.columns) {
				if (count++ >= MAX_COLUMNS) {
					sb.append("  ...\n");
					break;
				}
				sb.append("  ").append(column.name);
				if (hasText(column.type)) sb.append(' ').append(column.type);
				if (hasText(column.constraints)) sb.append(' ').append(column.constraints);
				if ("N".equalsIgnoreCase(column.nullable)) sb.append(" NOT NULL");
				if (hasText(column.comment)) sb.append(" -- ").append(oneLine(column.comment, 100));
				sb.append('\n');
			}
		}
		appendBlock(sb, "Previous conversation", history);
		appendBlock(sb, "Current SQL", currentSql);
		appendBlock(sb, "Selected part of the current SQL", selectedSql);
		appendBlock(sb, "Error from running the SQL", errorMessage);
		sb.append("\nRequest:\n").append(question).append('\n');
		return sb.toString();
	}

	/** 검증 실패 뒤 다시 만들게 하는 요청 */
	public static String retryUser(String reason) {
		return "The SQL you wrote was rejected by the SQL checker:\n" + reason + "\nFix it and answer again with the same JSON format.";
	}

	/** 테이블을 더 준 뒤 다시 만들게 하는 요청 */
	public static String moreSchemaUser(List<AiSchemaReader.Table> added) {
		return generationUser(added, null, "The tables you asked for are added above. Answer again with the same JSON format.", null, null, null);
	}

	private static void appendBlock(StringBuilder sb, String title, String text) {
		if (hasText(text)) {
			sb.append('\n').append(title).append(":\n").append(text.trim()).append('\n');
		}
	}

	private static String oneLine(String text, int max) {
		String line = text.replaceAll("\\s+", " ").trim();
		return line.length() > max ? line.substring(0, max) + "..." : line;
	}

	private static boolean hasText(String value) {
		return value != null && !value.trim().isEmpty();
	}
}
