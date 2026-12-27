package com.varsql.core.db.dataedit;

import java.util.ArrayList;
import java.util.List;

import lombok.Getter;
import lombok.Setter;

/**
 * 테이블 데이터 수정 정보.
 */
@Getter
@Setter
public class TableEditInfo {
	/** 행을 가리키는 방법 */
	public enum KeyType {
		/** DB 의 행 식별자(ROWID, ctid ...) */
		ROWID,
		/** primary key */
		PK,
		/** 비교할 수 있는 모든 컬럼 */
		ALL
	}

	/** message : 행을 찾을 컬럼이 없다 */
	public static final String MESSAGE_NO_KEY_COLUMN = "NO_KEY_COLUMN";
	/** message : 데이터 수정을 지원하지 않는 DB */
	public static final String MESSAGE_NOT_SUPPORTED = "NOT_SUPPORTED";

	private String schema;
	private String tableName;
	private KeyType keyType;
	/** PK : primary key 컬럼, ALL : 조건에 쓰는 컬럼, ROWID : 비어 있음 */
	private List<String> keyColumns = new ArrayList<>();
	private List<TableEditColumn> columns = new ArrayList<>();
	/** 수정 화면에 보여줄 데이터를 읽는 SQL. ROWID 방식이면 첫 컬럼이 행 식별자(rowIdColumn)다 */
	private String selectSql;
	/** 조회 결과에서 행 식별자가 들어 있는 컬럼 이름. ROWID 방식이 아니면 null */
	private String rowIdColumn;
	/** 수정할 수 있는지. false 면 message 에 이유(MESSAGE_*)가 있다 */
	private boolean editable = true;
	private String message;
}
