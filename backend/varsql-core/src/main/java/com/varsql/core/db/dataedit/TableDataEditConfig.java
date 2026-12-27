package com.varsql.core.db.dataedit;

import lombok.Builder;
import lombok.Getter;
import lombok.ToString;

/**
 * 테이블 데이터 수정의 DB 별 설정. 각 DB 의 XxxDataEditor(com.varsql.db.ext.{db})가 만들어 setConfig 로 등록한다.
 * 적지 않은 값은 기본값(행 식별자 없음, 드라이버가 알려주는 이름 감싸기, 스키마로 primary key 조회)이다.
 *
 * <pre>
 * TableDataEditConfig.builder().rowIdSelect("ROWIDTOCHAR({alias}.ROWID)").rowIdWhere("ROWID = CHARTOROWID(?)").build()
 * </pre>
 */
@Getter
@ToString
@Builder(toBuilder = true)
public class TableDataEditConfig {

	/** 행 식별자 값을 넣는 타입 */
	public enum RowIdBind { STRING, LONG }

	/** primary key 를 찾을 때 스키마를 넣는 자리 */
	public enum PrimaryKeyLookup {
		/** getPrimaryKeys(null, schema, table) */
		SCHEMA,
		/** getPrimaryKeys(schema, null, table) : MySQL 계열처럼 DB 이름이 catalog 인 DB */
		CATALOG,
		/** primary key 를 쓰지 않는다 */
		NONE
	}

	/** 이름을 감싸는 글자 : 드라이버가 알려주는 값을 쓴다 */
	public static final String QUOTE_AUTO = "auto";
	/** 이름을 감싸는 글자 : 감싸지 않는다 */
	public static final String QUOTE_NONE = "";

	public static final String DEFAULT_SELECT_SQL = "SELECT {rowId}{alias}.* FROM {table} {alias}";
	public static final String DEFAULT_UPDATE_SQL = "UPDATE {table} SET {set} WHERE {where}";
	public static final String DEFAULT_INSERT_SQL = "INSERT INTO {table} ({columns}) VALUES ({values})";
	public static final String DEFAULT_DELETE_SQL = "DELETE FROM {table} WHERE {where}";

	/** 데이터 수정을 지원하는지. false 면 화면에서 막는다 */
	@Builder.Default
	private final boolean supported = true;

	/** 행 식별자를 글자로 읽는 SELECT 식. {alias} : 테이블 별칭. 없으면 primary key → 모든 컬럼 순서로 행을 찾는다 */
	private final String rowIdSelect;

	/** 행 식별자 조건. 값 자리는 ? 하나 */
	private final String rowIdWhere;

	@Builder.Default
	private final RowIdBind rowIdBind = RowIdBind.STRING;

	/** 이름을 감싸는 글자 : QUOTE_AUTO / 글자 / QUOTE_NONE */
	@Builder.Default
	private final String identifierQuote = QUOTE_AUTO;

	@Builder.Default
	private final PrimaryKeyLookup primaryKeyLookup = PrimaryKeyLookup.SCHEMA;

	/** SQL 의 테이블 이름 앞에 스키마를 붙이는지. 스키마가 없는 DB(Firebird 5 이하)는 false */
	@Builder.Default
	private final boolean schemaQualified = true;

	/** 조회 SQL 틀. {rowId} : 행 식별자 컬럼(없으면 빈 값), {alias} : 테이블 별칭, {table} : 스키마.테이블 */
	@Builder.Default
	private final String selectSql = DEFAULT_SELECT_SQL;

	/** 수정 SQL 틀. {set} 의 ? 가 {where} 의 ? 보다 앞에 와야 한다 */
	@Builder.Default
	private final String updateSql = DEFAULT_UPDATE_SQL;

	/** 추가 SQL 틀. {columns} : 컬럼 목록, {values} : ? 목록 */
	@Builder.Default
	private final String insertSql = DEFAULT_INSERT_SQL;

	/** 삭제 SQL 틀 */
	@Builder.Default
	private final String deleteSql = DEFAULT_DELETE_SQL;

	/** 기본 설정(행 식별자 없이 primary key → 모든 컬럼) */
	public static TableDataEditConfig defaults() {
		return builder().build();
	}

	/** 데이터 수정을 지원하지 않는 설정 */
	public static TableDataEditConfig unsupported() {
		return builder().supported(false).build();
	}

	/** 행 식별자를 쓸 수 있는 설정인지(SELECT 식과 조건이 모두 있어야 한다) */
	public boolean hasRowId() {
		return rowIdSelect != null && !rowIdSelect.trim().isEmpty() && rowIdWhere != null && !rowIdWhere.trim().isEmpty();
	}
}
