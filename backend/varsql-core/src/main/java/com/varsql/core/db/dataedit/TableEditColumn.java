package com.varsql.core.db.dataedit;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 데이터 수정 대상 테이블의 컬럼.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class TableEditColumn {
	private String name;
	private int typeCode;
	private String typeName;
	/** 값을 고칠 수 있는 컬럼인지(BLOB, 바이너리, 자동 증가 등은 false) */
	private boolean editable;
	/** primary key 인지 */
	private boolean primaryKey;
	/** 행을 추가할 때 값을 꼭 적어야 하는 컬럼인지(NOT NULL 이고 기본값 / 자동 증가가 없다) */
	private boolean required;
	/** 긴 글 컬럼인지(CLOB, NCLOB, LONGVARCHAR 등). 화면은 표의 칸이 아니라 폼의 여러 줄 입력칸에서 고친다 */
	private boolean longText;

	public TableEditColumn(String name, int typeCode, String typeName, boolean editable, boolean primaryKey) {
		this(name, typeCode, typeName, editable, primaryKey, false, false);
	}

	public TableEditColumn(String name, int typeCode, String typeName, boolean editable, boolean primaryKey, boolean required) {
		this(name, typeCode, typeName, editable, primaryKey, required, false);
	}
}
