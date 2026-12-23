package com.varsql.web.app.ai.sql;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * AI SQL 프롬프트. 모델은 JSON 객체 하나만 답한다.
 *
 * 모델에게 보내는 문구는 코드에 두지 않는다.
 * <ul>
 *   <li>기본값 : src/main/resources/ai/sql-prompt_{언어}.md (사용자 언어에 맞는 파일, 없는 언어는 en). 형식은 그 파일의 머리말 주석에 있다.</li>
 *   <li>관리자 화면(AI 설정 &gt; AI 프롬프트)에서 게시한 프롬프트(VTAI_PROMPT)가 있으면 그것을 먼저 쓴다 : {@link #setOverrides(Overrides)}.
 *       종류(common, select, insert, update, delete, ddl)와 언어별로 덮어쓰고, 없는 것은 기본값을 쓴다.</li>
 * </ul>
 * 여기에는 구역을 이어 붙이는 순서와 스키마 표기(TABLE / VIEW 이름, 컬럼 나열)만 있다.
 */
public final class AiSqlPrompts {

	/** 프롬프트에 넣는 컬럼 수 상한(테이블 하나) */
	private static final int MAX_COLUMNS = 200;

	/** 프롬프트 파일이 있는 언어(화면이 지원하는 언어). 그 밖의 언어는 DEFAULT_LANGUAGE 의 파일을 쓴다 */
	public static final List<String> PROMPT_LANGUAGES = List.of("ko", "en", "ja", "zh");

	static final String DEFAULT_LANGUAGE = "en";

	/** 공통 프롬프트 종류(문장 종류와 관계없는 구역 전부) */
	public static final String TYPE_COMMON = "common";

	/** 문장 종류별 프롬프트 종류 → 구역 이름. 이 순서로 프롬프트에 붙인다 */
	public static final Map<String, String> TYPE_SECTIONS;
	static {
		Map<String, String> map = new LinkedHashMap<>();
		map.put("select", "rules-select");
		map.put("insert", "rules-insert");
		map.put("update", "rules-update");
		map.put("delete", "rules-delete");
		map.put("ddl", "rules-ddl");
		TYPE_SECTIONS = java.util.Collections.unmodifiableMap(map);
	}

	/** 공통 프롬프트(common)에 꼭 있어야 하는 구역 */
	public static final List<String> COMMON_SECTIONS = List.of("table-selection", "generation", "task-fix", "task-refine", "selection-only",
			"rules-common", "answer-format", "labels", "retry-invalid", "retry-format", "retry-empty", "more-schema", "fix-request");

	/** labels 구역에 꼭 있어야 하는 이름 */
	public static final List<String> LABELS = List.of("tables", "schema", "no-tables", "history", "current-sql", "selected-sql", "error", "request",
			"history-user", "history-sql", "history-question");

	/** 공통 프롬프트에 꼭 있어야 하는 자리표시자(구역 → 자리표시자) */
	private static final Map<String, String> PLACEHOLDERS = Map.of("table-selection", "{MAX_TABLES}", "generation", "{DIALECT}", "retry-invalid", "{REASON}");

	/** 기본값(파일) : 언어별로 처음 쓸 때 한 번 읽는다. PROMPTS 의 키는 "언어|모델" */
	private static final Map<String, Prompt> DEFAULTS = new ConcurrentHashMap<>();

	/** 기본값에 게시한 프롬프트를 덮어쓴 결과. reload() 로 비운다 */
	private static final Map<String, Prompt> PROMPTS = new ConcurrentHashMap<>();

	private static volatile Overrides overrides;

	/** 이 요청에 쓰는 AI 모델. 프롬프트를 모델 / Provider 별로 둘 수 있어서 요청마다 정한다 */
	private static final ThreadLocal<String> MODEL = new ThreadLocal<>();

	/** 이 스레드의 요청에 쓰는 AI 모델을 정한다. 요청이 끝나면 {@link #clearModel()} 을 부른다 */
	public static void selectModel(String modelId) {
		MODEL.set(modelId);
	}

	public static void clearModel() {
		MODEL.remove();
	}

	private AiSqlPrompts() {
	}

	/** 게시한 프롬프트(VTAI_PROMPT)를 주는 쪽 */
	public interface Overrides {
		/**
		 * @param type     common, select, insert, update, delete, ddl
		 * @param language ko, en, ja, zh
		 * @param modelId  요청에 쓰는 AI 모델(VTAI_MODEL). 모를 때는 null
		 * @return 게시한 내용(markdown). 없으면 null → 기본값을 쓴다
		 */
		String content(String type, String language, String modelId);
	}

	public static void setOverrides(Overrides source) {
		overrides = source;
		reload();
	}

	/** 게시한 프롬프트가 바뀌었을 때 부른다 */
	public static void reload() {
		PROMPTS.clear();
	}

	/** 프롬프트 하나 : 구역 이름 → 글, labels 구역의 이름 → 글 */
	static final class Prompt {
		final Map<String, String> sections;
		final Map<String, String> labels;

		Prompt(Map<String, String> sections, Map<String, String> labels) {
			this.sections = sections;
			this.labels = labels;
		}
	}

	/** 언어 코드(ko, en-US, zh_CN ...)를 프롬프트 파일이 있는 언어로 바꾼다 */
	public static String promptLanguage(String language) {
		String code = language == null ? "" : language.trim().toLowerCase(Locale.ROOT);
		int cut = code.indexOf('-') >= 0 ? code.indexOf('-') : code.indexOf('_');
		if (cut > 0) code = code.substring(0, cut);
		return PROMPT_LANGUAGES.contains(code) ? code : DEFAULT_LANGUAGE;
	}

	/** 프롬프트 파일(classpath) : src/main/resources/ai/sql-prompt_{언어}.md */
	static String promptResource(String language) {
		return "ai/sql-prompt_" + promptLanguage(language) + ".md";
	}

	static Prompt defaults(String language) {
		return DEFAULTS.computeIfAbsent(promptLanguage(language), (code) -> readPrompt(promptResource(code)));
	}

	static Prompt prompt(String language) {
		String code = promptLanguage(language);
		String modelId = MODEL.get();
		return PROMPTS.computeIfAbsent(code + "|" + (modelId == null ? "" : modelId), (key) -> build(code, modelId));
	}

	/** 기본값에 게시한 프롬프트를 덮어쓴다. 게시한 내용을 쓸 수 없으면(구역 누락 등) 그 종류는 기본값을 쓴다 */
	private static Prompt build(String code, String modelId) {
		Prompt base = defaults(code);
		Overrides source = overrides;
		if (source == null) {
			return base;
		}
		Map<String, String> sections = new LinkedHashMap<>(base.sections);
		Map<String, String> labels = base.labels;
		try {
			String common = source.content(TYPE_COMMON, code, modelId);
			if (hasText(common) && validateCommon(common) == null) {
				Map<String, String> parsed = parseSections(common);
				for (String name : COMMON_SECTIONS) {
					sections.put(name, parsed.get(name));
				}
				labels = parseLabels(parsed.get("labels"));
			}
			for (Map.Entry<String, String> type : TYPE_SECTIONS.entrySet()) {
				String text = source.content(type.getKey(), code, modelId);
				if (hasText(text)) {
					sections.put(type.getValue(), cleanText(text));
				}
			}
		} catch (RuntimeException e) {
			// 게시한 프롬프트를 읽지 못하면 기본값으로 답한다(AI 기능이 멈추지 않게)
			return base;
		}
		return new Prompt(sections, labels);
	}

	/** 주석(&lt;!-- --&gt;)과 BOM 을 빼고 줄 끝을 맞춘다. 빈 줄은 하나로 줄인다 */
	static String cleanText(String text) {
		return text.replace("\uFEFF", "").replace("\r\n", "\n").replace('\r', '\n').replaceAll("(?s)<!--.*?-->", "").replaceAll("\n{3,}", "\n\n").trim();
	}

	/** "# 이름" 줄로 구역을 나눈다(이름 → 글). 구역 안의 글은 그대로 둔다("## " 소제목 포함) */
	public static Map<String, String> parseSections(String text) {
		Map<String, StringBuilder> raw = new LinkedHashMap<>();
		StringBuilder current = null;
		for (String line : cleanText(text == null ? "" : text).split("\n", -1)) {
			if (line.matches("# [a-z][a-z-]*\\s*")) {
				current = new StringBuilder();
				raw.put(line.substring(2).trim(), current);
			} else if (current != null) {
				current.append(line).append('\n');
			}
		}
		Map<String, String> sections = new LinkedHashMap<>();
		for (Map.Entry<String, StringBuilder> entry : raw.entrySet()) {
			sections.put(entry.getKey(), entry.getValue().toString().trim());
		}
		return sections;
	}

	static Map<String, String> parseLabels(String section) {
		Map<String, String> labels = new LinkedHashMap<>();
		for (String line : (section == null ? "" : section).split("\n")) {
			int colon = line.indexOf(':');
			if (line.startsWith("- ") && colon > 2) {
				labels.put(line.substring(2, colon).trim(), line.substring(colon + 1).trim());
			}
		}
		return labels;
	}

	/**
	 * 공통 프롬프트(common) 검사 : 구역, labels 이름, 자리표시자가 모두 있어야 한다.
	 *
	 * @return 문제가 없으면 null, 있으면 사유(무엇이 빠졌는지)
	 */
	public static String validateCommon(String text) {
		Map<String, String> sections = parseSections(text);
		for (String name : COMMON_SECTIONS) {
			if (!hasText(sections.get(name))) {
				return "section is missing : # " + name;
			}
		}
		Map<String, String> labels = parseLabels(sections.get("labels"));
		for (String name : LABELS) {
			if (!hasText(labels.get(name))) {
				return "label is missing : " + name;
			}
		}
		for (Map.Entry<String, String> entry : PLACEHOLDERS.entrySet()) {
			if (!sections.get(entry.getKey()).contains(entry.getValue())) {
				return "placeholder is missing : " + entry.getValue() + " in # " + entry.getKey();
			}
		}
		return null;
	}

	/** 기본값(파일)의 내용을 관리 화면에서 고칠 수 있는 markdown 으로 돌려준다 */
	public static String defaultContent(String type, String language) {
		Prompt base = defaults(language);
		if (TYPE_COMMON.equals(type)) {
			StringBuilder sb = new StringBuilder();
			for (String name : COMMON_SECTIONS) {
				if (sb.length() > 0) sb.append('\n');
				sb.append("# ").append(name).append("\n\n").append(base.sections.get(name)).append('\n');
			}
			return sb.toString();
		}
		String section = TYPE_SECTIONS.get(type);
		if (section == null) {
			throw new IllegalArgumentException("unknown AI SQL prompt type : " + type);
		}
		return base.sections.get(section) + "\n";
	}

	/**
	 * 프롬프트 파일을 읽는다. 주석(&lt;!-- --&gt;)은 빼고 "# 이름" 줄로 구역을 나눈다.
	 * 파일이 없거나, 구역 / labels 이름이 빠졌거나 비어 있으면 IllegalStateException (문구 없이 조용히 동작하지 않게 한다).
	 */
	static Prompt readPrompt(String resource) {
		String text;
		try (InputStream in = AiSqlPrompts.class.getClassLoader().getResourceAsStream(resource)) {
			if (in == null) {
				throw new IllegalStateException("AI SQL prompt not found : " + resource);
			}
			text = new String(in.readAllBytes(), StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new IllegalStateException("AI SQL prompt cannot be read : " + resource, e);
		}
		String invalid = validateCommon(text);
		if (invalid != null) {
			throw new IllegalStateException("AI SQL prompt " + invalid + " (" + resource + ")");
		}
		Map<String, String> sections = parseSections(text);
		for (String name : TYPE_SECTIONS.values()) {
			if (!hasText(sections.get(name))) {
				throw new IllegalStateException("AI SQL prompt section is missing : # " + name + " (" + resource + ")");
			}
		}
		return new Prompt(sections, parseLabels(sections.get("labels")));
	}

	private static String section(String language, String name) {
		return prompt(language).sections.get(name);
	}

	/** 사용자 글의 구역 제목, 이전 대화의 말하는 쪽 이름 */
	public static String label(String language, String name) {
		String label = prompt(language).labels.get(name);
		if (label == null) {
			throw new IllegalArgumentException("unknown AI SQL prompt label : " + name);
		}
		return label;
	}

	/** 1차 : 필요한 테이블 고르기 */
	public static String tableSelectionSystem(String language, String dialect, int maxTables) {
		return section(language, "table-selection").replace("{DIALECT}", dialect).replace("{MAX_TABLES}", String.valueOf(maxTables));
	}

	public static String tableSelectionUser(String language, List<AiSchemaReader.Table> tables, String history, String question, String currentSql) {
		StringBuilder sb = new StringBuilder();
		sb.append(label(language, "tables")).append(":\n");
		for (AiSchemaReader.Table table : tables) {
			sb.append("- ").append(table.name);
			if (hasText(table.remarks)) {
				sb.append(" : ").append(oneLine(table.remarks, 120));
			}
			sb.append('\n');
		}
		appendBlock(sb, label(language, "history"), history);
		appendBlock(sb, label(language, "current-sql"), currentSql);
		sb.append('\n').append(label(language, "request")).append(":\n").append(question).append('\n');
		return sb.toString();
	}

	/** 2차 : SQL 만들기. 첫머리와 공통 규칙 → 작업별 규칙 → SQL 작성 규칙 → 응답 형식 */
	public static String generationSystem(String language, String dialect, String kind, boolean selectionOnly) {
		StringBuilder sb = new StringBuilder();
		sb.append(section(language, "generation").replace("{DIALECT}", dialect)).append('\n');
		if ("fix".equals(kind)) {
			sb.append(section(language, "task-fix")).append('\n');
		} else if ("refine".equals(kind)) {
			sb.append(section(language, "task-refine")).append('\n');
		}
		if (selectionOnly) {
			sb.append(section(language, "selection-only")).append('\n');
		}
		// SQL 작성 규칙 : 공통 → 문장 종류별
		sb.append('\n').append(section(language, "rules-common")).append("\n\n");
		for (String name : TYPE_SECTIONS.values()) {
			sb.append(section(language, name)).append("\n\n");
		}
		sb.append(section(language, "answer-format"));
		return sb.toString();
	}

	public static String generationUser(String language, List<AiSchemaReader.Table> tables, String history, String question, String currentSql,
			String selectedSql, String errorMessage) {
		StringBuilder sb = new StringBuilder();
		sb.append(label(language, "schema")).append(":\n");
		if (tables.isEmpty()) {
			sb.append(label(language, "no-tables")).append('\n');
		}
		// 스키마 표기 : TABLE / VIEW 이름 -- 설명, 그 아래 컬럼(이름 자료형 제약 NOT NULL -- 설명)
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
		appendBlock(sb, label(language, "history"), history);
		appendBlock(sb, label(language, "current-sql"), currentSql);
		appendBlock(sb, label(language, "selected-sql"), selectedSql);
		appendBlock(sb, label(language, "error"), errorMessage);
		sb.append('\n').append(label(language, "request")).append(":\n").append(question).append('\n');
		return sb.toString();
	}

	/** 검증 실패 뒤 다시 만들게 하는 요청 */
	public static String retryUser(String language, String reason) {
		return section(language, "retry-invalid").replace("{REASON}", reason == null ? "" : reason);
	}

	/** 답이 JSON 이 아닐 때 다시 답하게 하는 요청 */
	public static String retryFormatUser(String language) {
		return section(language, "retry-format");
	}

	/** 답의 SQL 이 비었을 때 다시 답하게 하는 요청 */
	public static String retryEmptyUser(String language) {
		return section(language, "retry-empty");
	}

	/** 테이블을 더 준 뒤 다시 만들게 하는 요청 */
	public static String moreSchemaUser(String language, List<AiSchemaReader.Table> added) {
		return generationUser(language, added, null, section(language, "more-schema"), null, null, null);
	}

	/** 오류 고치기에서 사용자가 요청 글을 쓰지 않았을 때의 요청 */
	public static String fixRequest(String language) {
		return section(language, "fix-request");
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
