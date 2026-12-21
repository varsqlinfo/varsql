package com.varsql.core.sql.template;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.util.DataTypeUtils;
import com.varsql.core.db.util.DbMetaUtils;
import com.varsql.core.db.valueobject.ColumnInfo;
import com.varsql.core.db.valueobject.ConstraintInfo;
import com.varsql.core.sql.ConstraintType;
import com.daracl.common.utils.StringUtils;

/**
 * -----------------------------------------------------------------------------
 * @desc		: 템플릿 함수. TemplateFactory 가 네임스페이스 h 로 등록한다. 템플릿에서 ${h:addChar(i, '', ',')} 처럼 부른다.
 *-----------------------------------------------------------------------------
 */
public final class TemplateHelpers {

	/**
	 * 첫 항목이면 first, 아니면 other. 목록 구분자(,)를 붙일 때 쓴다.
	 *
	 * @param index 순번(0 부터) 또는 true(첫 항목) / false
	 */
	public String addChar(Object index, String first, String other) {
		if (index instanceof Boolean b) {
			return b ? first : other;
		}
		int idx = index instanceof Number n ? n.intValue() : 0;
		return idx < 1 ? first : other;
	}

	/** 공백(null / 빈 문자열 / 공백 문자열)이 아니면 true */
	public boolean isNotEmpty(Object value) {
		return !isEmpty(value);
	}

	/** null, 빈 문자열, 공백 문자열이면 true. 문자열이 아닌 값은 null 일 때만 true */
	public boolean isEmpty(Object value) {
		if (value == null) {
			return true;
		}
		if (value instanceof CharSequence cs) {
			return StringUtils.isBlank(cs.toString());
		}
		return false;
	}

	/**
	 * SQL 문자열 리터럴 안에 넣을 값. 작은따옴표를 두 번 써서 리터럴이 끊기지 않게 한다. 템플릿에서 '${h:sqlStr(comment)}' 처럼 쓴다.
	 * 예) 등록일 'x' → 등록일 ''x''
	 */
	public String sqlStr(Object value) {
		return value == null ? "" : String.valueOf(value).replace("'", "''");
	}

	/** XML 텍스트 / 속성 값 이스케이프(설정 파일 템플릿용) */
	public String xml(Object value) {
		if (value == null) {
			return "";
		}
		String s = String.valueOf(value);
		StringBuilder sb = new StringBuilder(s.length() + 16);
		for (int i = 0; i < s.length(); i++) {
			char c = s.charAt(i);
			switch (c) {
				case '&' -> sb.append("&amp;");
				case '<' -> sb.append("&lt;");
				case '>' -> sb.append("&gt;");
				case '"' -> sb.append("&quot;");
				case '\'' -> sb.append("&apos;");
				default -> sb.append(c);
			}
		}
		return sb.toString();
	}

	/**
	 * 인덱스 DDL 키워드
	 *
	 * @param mode unique : 유니크 인덱스면 "unique" / ascDesc : 내림차순이면 "desc"
	 * @param item 인덱스 컬럼 정보(Map)
	 */
	public String ddlIndexKeyword(String mode, Map<?, ?> item) {
		if (item == null) {
			return "";
		}
		if ("unique".equalsIgnoreCase(mode)) {
			return ConstraintType.UNIQUE.typeEquals(String.valueOf(item.get("type"))) ? "unique" : "";
		}
		if ("ascDesc".equalsIgnoreCase(mode)) {
			return "ASC".equalsIgnoreCase(String.valueOf(item.get("ascOrDesc"))) ? "" : "desc";
		}
		return "";
	}

	/**
	 * 인덱스 컬럼 목록. "컬럼 [desc]" 를 "," 로 잇는다. 예) A ,B desc
	 *
	 * @param items 인덱스 컬럼 정보(Map) 목록
	 */
	public String indexColumns(List<?> items) {
		if (items == null) {
			return "";
		}
		StringBuilder sb = new StringBuilder();
		for (int i = 0; i < items.size(); i++) {
			Map<?, ?> item = (Map<?, ?>) items.get(i);
			sb.append(addChar(i, "", ",")).append(item.get("columnName")).append(' ').append(ddlIndexKeyword("ascDesc", item));
		}
		return sb.toString();
	}

	/**
	 * 테이블 컬럼 DDL 값
	 *
	 * @param mode typeAndLength : 타입(길이) / default : 기본값 절 / nullable : not null 절
	 * @param item 컬럼 정보
	 * @param dbType DB 종류
	 */
	public String ddlTableValue(String mode, ColumnInfo item, String dbType) {
		if (item == null) {
			item = new ColumnInfo();
		}
		String typeName = item.getTypeName();
		DataType dataTypeInfo = DataTypeUtils.getDataType(typeName, dbType == null ? "OTHER" : dbType, item);

		if (StringUtils.isBlank(typeName)) {
			typeName = dataTypeInfo.getTypeName();
		}

		if ("typeAndLength".equals(mode)) {
			if (!StringUtils.isBlank(item.getTypeAndLength())) {
				return item.getTypeAndLength();
			}
			BigDecimal columnSize = item.getLength();
			return dataTypeInfo.getJDBCDataTypeMetaInfo().getTypeAndLength(typeName, dataTypeInfo, null, (columnSize == null ? -1 : columnSize.longValue()),
					item.getDataPrecision(), item.getDecimalDigits());
		}

		if ("default".equals(mode)) {
			return DbMetaUtils.getDefaultValue(item.getDefaultVal(), dataTypeInfo, true);
		}

		if ("nullable".equals(mode)) {
			return DbMetaUtils.getNotNullValue(item.getNullable());
		}
		return "";
	}

	/**
	 * 제약 조건 목록을 제약 조건 이름별로 묶는다. 종류(PK / UQ / FK ...)가 처음 나온 순서, 같은 종류 안에서는 이름이 처음 나온 순서다.
	 *
	 * @param keyList 제약 조건 컬럼 목록
	 * @return [{ type, name, columns : "A, B", referencedTable, referencedColumns : "X, Y" }]
	 */
	public List<Map<String, Object>> constraintKeys(Collection<ConstraintInfo> keyList) {
		List<Map<String, Object>> result = new ArrayList<>();
		if (keyList == null || keyList.isEmpty()) {
			return result;
		}

		Map<String, Map<String, List<ConstraintInfo>>> byType = new LinkedHashMap<>();
		for (ConstraintInfo item : keyList) {
			byType.computeIfAbsent(item.getType(), k -> new LinkedHashMap<>())
				.computeIfAbsent(item.getConstraintName(), k -> new ArrayList<>())
				.add(item);
		}

		byType.forEach((type, byName) -> byName.forEach((name, cols) -> {
			StringJoiner columns = new StringJoiner(", ");
			StringJoiner referencedColumns = new StringJoiner(", ");
			for (ConstraintInfo col : cols) {
				columns.add(String.valueOf(col.getColumnName()));
				if (col.getReferencedColumnName() != null) {
					referencedColumns.add(col.getReferencedColumnName());
				}
			}
			Map<String, Object> key = new LinkedHashMap<>();
			key.put("type", type);
			key.put("name", name);
			key.put("columns", columns.toString());
			key.put("referencedTable", cols.get(0).getReferencedTableName());
			key.put("referencedColumns", referencedColumns.toString());
			result.add(key);
		}));
		return result;
	}
}
