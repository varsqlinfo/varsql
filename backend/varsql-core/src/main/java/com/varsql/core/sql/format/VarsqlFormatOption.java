package com.varsql.core.sql.format;

import java.util.Locale;
import java.util.Map;

import com.daracl.sql.formatter.api.CommaPosition;
import com.daracl.sql.formatter.api.KeywordCase;
import com.daracl.sql.formatter.api.LogicalOperatorNewline;
import com.daracl.sql.formatter.api.SqlFormatOptions;

/**
 * SQL 포맷 설정(설정 > SQL 포맷 설정). 화면이 보낸 값을 검사해 daracl-sql-formatter 옵션으로 바꾼다.
 * 없거나 틀린 값은 포맷터 기본값(설정을 넣기 전 동작)을 쓴다.
 */
public final class VarsqlFormatOption {

	public static final String KEYWORD_CASE = "keywordCase";
	public static final String INDENT_SIZE = "indentSize";
	public static final String USE_TABS = "useTabs";
	public static final String COMMA_POSITION = "commaPosition";
	public static final String LOGICAL_OPERATOR_NEWLINE = "logicalOperatorNewline";
	public static final String MAX_INLINE_WIDTH = "maxInlineWidth";
	public static final String LINES_BETWEEN_STATEMENTS = "linesBetweenStatements";
	public static final String KEEP_COMMENTS = "keepComments";

	/** 화면이 보내는 설정 이름 */
	public static final String[] KEYS = { KEYWORD_CASE, INDENT_SIZE, USE_TABS, COMMA_POSITION, LOGICAL_OPERATOR_NEWLINE, MAX_INLINE_WIDTH,
			LINES_BETWEEN_STATEMENTS, KEEP_COMMENTS };

	private static final SqlFormatOptions DEFAULTS = SqlFormatOptions.defaults();

	private final KeywordCase keywordCase;
	private final int indentSize;
	private final boolean useTabs;
	private final CommaPosition commaPosition;
	private final LogicalOperatorNewline logicalOperatorNewline;
	private final int maxInlineWidth;
	private final int linesBetweenStatements;
	private final boolean keepComments;

	private VarsqlFormatOption(Map<String, ?> values) {
		this.keywordCase = toEnum(KeywordCase.class, values.get(KEYWORD_CASE), DEFAULTS.keywordCase());
		this.indentSize = toInt(values.get(INDENT_SIZE), 1, SqlFormatOptions.MAX_INDENT_SIZE, DEFAULTS.indentSize());
		this.useTabs = toBoolean(values.get(USE_TABS), DEFAULTS.useTabs());
		this.commaPosition = toEnum(CommaPosition.class, values.get(COMMA_POSITION), DEFAULTS.commaPosition());
		this.logicalOperatorNewline = toEnum(LogicalOperatorNewline.class, values.get(LOGICAL_OPERATOR_NEWLINE), DEFAULTS.logicalOperatorNewline());
		this.maxInlineWidth = toInt(values.get(MAX_INLINE_WIDTH), 0, SqlFormatOptions.MAX_INLINE_WIDTH, DEFAULTS.maxInlineWidth());
		this.linesBetweenStatements = toInt(values.get(LINES_BETWEEN_STATEMENTS), 0, SqlFormatOptions.MAX_LINES_BETWEEN_STATEMENTS,
				DEFAULTS.linesBetweenStatements());
		this.keepComments = toBoolean(values.get(KEEP_COMMENTS), DEFAULTS.keepComments());
	}

	/** 포맷터 기본값 */
	public static VarsqlFormatOption defaults() {
		return new VarsqlFormatOption(Map.of());
	}

	/** 화면이 보낸 값(이름 → 값)으로 만든다. null 이면 기본값 */
	public static VarsqlFormatOption of(Map<String, ?> values) {
		return new VarsqlFormatOption(values == null ? Map.of() : values);
	}

	/** 방언만 정한 builder 에 설정을 얹는다 */
	public SqlFormatOptions.Builder applyTo(SqlFormatOptions.Builder builder) {
		return builder.keywordCase(keywordCase).indentSize(indentSize).useTabs(useTabs).commaPosition(commaPosition)
				.logicalOperatorNewline(logicalOperatorNewline).maxInlineWidth(maxInlineWidth).linesBetweenStatements(linesBetweenStatements)
				.keepComments(keepComments);
	}

	private static <E extends Enum<E>> E toEnum(Class<E> type, Object value, E fallback) {
		if (value == null) {
			return fallback;
		}
		try {
			return Enum.valueOf(type, value.toString().trim().toUpperCase(Locale.ROOT));
		} catch (IllegalArgumentException e) {
			return fallback;
		}
	}

	private static int toInt(Object value, int min, int max, int fallback) {
		if (value == null) {
			return fallback;
		}
		try {
			int number = Integer.parseInt(value.toString().trim());
			return number < min || number > max ? fallback : number;
		} catch (NumberFormatException e) {
			return fallback;
		}
	}

	private static boolean toBoolean(Object value, boolean fallback) {
		if (value == null) {
			return fallback;
		}
		String text = value.toString().trim();
		if ("true".equalsIgnoreCase(text) || "Y".equalsIgnoreCase(text)) {
			return true;
		}
		if ("false".equalsIgnoreCase(text) || "N".equalsIgnoreCase(text)) {
			return false;
		}
		return fallback;
	}
}
