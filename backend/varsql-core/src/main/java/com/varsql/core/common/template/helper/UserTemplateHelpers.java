package com.varsql.core.common.template.helper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;

/**
 * 사용자 템플릿 도우미(네임스페이스 h). 템플릿에서 ${h:camelCase(c.name)} 처럼 부른다.
 *
 * 글자를 바꾸는 함수(camelCase, pascalCase, capitalize, upperCase, lowerCase, bind)는 목록을 받으면 항목마다 바꾼 목록을 돌려준다.
 * 컬럼은 이름(name), 타입(typeName, typeCode), 제약(constraints), 설명(comment) 등을 가진 Map 이다.
 */
public class UserTemplateHelpers {

	/** USER_NAME → userName(밑줄 기준. 예전 화면 convertCamel 과 같다) */
	public Object camelCase(Object value) {
		return map(value, UserTemplateHelpers::toCamel);
	}

	/** USER_NAME → UserName(클래스 이름) */
	public Object pascalCase(Object value) {
		return map(value, text -> capitalizeText(toCamel(text)));
	}

	/** 첫 글자만 대문자 */
	public Object capitalize(Object value) {
		return map(value, UserTemplateHelpers::capitalizeText);
	}

	public Object upperCase(Object value) {
		return map(value, text -> text.toUpperCase(Locale.ROOT));
	}

	public Object lowerCase(Object value) {
		return map(value, text -> text.toLowerCase(Locale.ROOT));
	}

	/** 이름 → #{이름}(SQL 바인드 파라미터) */
	public Object bind(Object value) {
		return map(value, text -> "#{" + text + "}");
	}

	/** 작은따옴표로 감싼다(안의 ' 는 '' 로 바꾼다) */
	public Object quote(Object value) {
		return map(value, text -> "'" + text.replace("'", "''") + "'");
	}

	/** SQL 문자열 값 : ' 를 '' 로 바꾼다(따옴표는 붙이지 않는다) */
	public Object sqlStr(Object value) {
		return map(value, text -> text.replace("'", "''"));
	}

	/** 목록을 구분자로 잇는다 */
	public String join(Object values, String separator) {
		List<String> texts = new ArrayList<>();
		for (Object item : list(values)) {
			texts.add(text(item));
		}
		return String.join(separator == null ? "" : separator, texts);
	}

	/** 컬럼 목록 → 컬럼 이름 목록 */
	public List<String> names(Object columns) {
		List<String> result = new ArrayList<>();
		for (Object column : list(columns)) {
			result.add(text(field(column, "name")));
		}
		return result;
	}

	/** 순번이 0(첫 항목)이면 빈 값, 아니면 구분자 */
	public String sep(Object index, String separator) {
		return number(index) < 1 ? "" : (separator == null ? "" : separator);
	}

	/** 첫 항목(순번 0 또는 true)이면 first, 아니면 other(예전 addChar) */
	public Object addChar(Object index, Object first, Object other) {
		if (index instanceof Boolean flag) {
			return flag ? first : other;
		}
		return number(index) < 1 ? first : other;
	}

	/** PK 컬럼인지(constraints 가 PK 이거나 PRIMARY 를 담는다) */
	public boolean isPk(Object column) {
		String constraints = text(field(column, "constraints"));
		return "PK".equals(constraints) || constraints.toUpperCase(Locale.ROOT).contains("PRIMARY");
	}

	/** PK 컬럼만 */
	public List<Object> pkColumns(Object columns) {
		List<Object> result = new ArrayList<>();
		for (Object column : list(columns)) {
			if (isPk(column)) {
				result.add(column);
			}
		}
		return result;
	}

	/** PK 가 아닌 컬럼만 */
	public List<Object> pkExcludeColumns(Object columns) {
		List<Object> result = new ArrayList<>();
		for (Object column : list(columns)) {
			if (!isPk(column)) {
				result.add(column);
			}
		}
		return result;
	}

	/** 이름이 names 에 있는 컬럼을 뺀다. 이름은 대소문자 / 밑줄을 무시하고 비교한다(REG_DT, regDt 모두 같다) */
	public List<Object> excludeColumns(Object columns, Object names) {
		Set<String> skip = new HashSet<>();
		for (Object name : list(names)) {
			skip.add(normalize(text(name)));
		}
		List<Object> result = new ArrayList<>();
		for (Object column : list(columns)) {
			if (!skip.contains(normalize(text(field(column, "name"))))) {
				result.add(column);
			}
		}
		return result;
	}

	/** 컬럼(typeCode, typeName) → 자바 타입. 모르면 Object */
	public String javaType(Object column) {
		String byCode = JAVA_TYPES.get(text(field(column, "typeCode")).toUpperCase(Locale.ROOT));
		if (byCode != null) {
			return byCode;
		}
		String typeName = text(field(column, "typeName")).toUpperCase(Locale.ROOT);
		// VARCHAR(100) 처럼 길이가 붙은 이름
		int paren = typeName.indexOf('(');
		if (paren > 0) {
			typeName = typeName.substring(0, paren).trim();
		}
		return JAVA_TYPES.getOrDefault(typeName, "Object");
	}

	/** JDBC 타입 코드 / 이름 → 자바 타입(예전 화면 varsql.db.conts.js 의 표) */
	private static final Map<String, String> JAVA_TYPES = new HashMap<>();

	static {
		Object[][] types = {
			{ -7, "BIT", "Boolean" }, { -6, "TINYINT", "int" }, { 5, "SMALLINT", "int" }, { 4, "INTEGER", "int" },
			{ -5, "BIGINT", "long" }, { 6, "FLOAT", "float" }, { 7, "REAL", "float" }, { 8, "DOUBLE", "double" },
			{ 2, "NUMERIC", "BigDecimal" }, { 3, "DECIMAL", "BigDecimal" }, { 1, "CHAR", "String" }, { 12, "VARCHAR", "String" },
			{ -1, "LONGVARCHAR", "String" }, { 91, "DATE", "Date" }, { 92, "TIME", "Time" }, { 93, "TIMESTAMP", "Timestamp" },
			{ -2, "BINARY", "String" }, { -3, "VARBINARY", "byte[]" }, { -4, "LONGVARBINARY", "byte[]" }, { 0, "NULL", "Object" },
			{ 1111, "NVARCHAR2", "String" }, { 2000, "JAVA_OBJECT", "Object" }, { 2001, "DISTINCT", "Object" }, { 2002, "STRUCT", "Object" },
			{ 2003, "ARRAY", "Object" }, { 2004, "BLOB", "Object" }, { 2005, "CLOB", "String" }, { 2006, "REF", "Object" },
			{ 70, "DATALINK", "Object" }, { 16, "BOOLEAN", "boolean" }, { -8, "ROWID", "Object" }, { -15, "NCHAR", "String" },
			{ -9, "NVARCHAR", "String" }, { -16, "LONGNVARCHAR", "String" }, { 2011, "NCLOB", "String" }, { 2009, "SQLXML", "String" },
		};
		for (Object[] type : types) {
			JAVA_TYPES.put(String.valueOf(type[0]), (String) type[2]);
			JAVA_TYPES.put((String) type[1], (String) type[2]);
		}
		JAVA_TYPES.put("INT", "int");
		JAVA_TYPES.put("TEXT", "String");
		JAVA_TYPES.put("DATETIME", "Timestamp");
		JAVA_TYPES.put("VARCHAR2", "String");
		JAVA_TYPES.put("NUMBER", "BigDecimal");
	}

	private static String toCamel(String text) {
		String lower = text.toLowerCase(Locale.ROOT);
		StringBuilder sb = new StringBuilder(lower.length());
		boolean upper = false;
		for (int i = 0; i < lower.length(); i++) {
			char ch = lower.charAt(i);
			if (ch == '_') {
				upper = true;
				continue;
			}
			sb.append(upper ? Character.toUpperCase(ch) : ch);
			upper = false;
		}
		return sb.toString();
	}

	private static String capitalizeText(String text) {
		return text.isEmpty() ? text : Character.toUpperCase(text.charAt(0)) + text.substring(1);
	}

	private static String normalize(String name) {
		return name.replace("_", "").toLowerCase(Locale.ROOT);
	}

	private static Object map(Object value, Function<String, String> fn) {
		if (value instanceof Collection<?> || value instanceof Object[]) {
			List<String> result = new ArrayList<>();
			for (Object item : list(value)) {
				result.add(fn.apply(text(item)));
			}
			return result;
		}
		return fn.apply(text(value));
	}

	private static List<?> list(Object value) {
		if (value instanceof List<?> list) {
			return list;
		}
		if (value instanceof Collection<?> collection) {
			return new ArrayList<>(collection);
		}
		if (value instanceof Object[] array) {
			return java.util.Arrays.asList(array);
		}
		return value == null ? List.of() : List.of(value);
	}

	private static Object field(Object item, String name) {
		return item instanceof Map<?, ?> map ? map.get(name) : null;
	}

	private static String text(Object value) {
		return value == null ? "" : String.valueOf(value);
	}

	private static double number(Object value) {
		if (value instanceof Number num) {
			return num.doubleValue();
		}
		try {
			return Double.parseDouble(text(value));
		} catch (NumberFormatException e) {
			return 0;
		}
	}
}
