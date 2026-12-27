package com.varsql.db.ext.altibase;

import java.sql.Types;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;

/**
 * 테이블 데이터 수정 — Altibase : 행 식별자를 쓰지 않고 primary key → 모든 컬럼 순서로 행을 가리킨다(기본 설정).
 * CLOB 은 고칠 수 없게 둔다 — JDBC 8.1.0.0.3 드라이버로 7.3 서버에 넣어 보면(2026-12-27)
 * 문자 스트림(setCharacterStream / setClob)은 서버가 연결을 끊고(ERR-71004), 글자(setString / setObject)는 오류 없이 값이 잘린다(54,000 자 → 2,558 자).
 */
public class AltibaseDataEditor extends AbstractTableDataEditor {

	public AltibaseDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		// 기본 설정으로 동작한다. 이 DB 만의 값이 필요하면 setConfig(TableDataEditConfig.builder()...build()) 로 등록한다.
	}

	/** 글 LOB 을 안전하게 넣을 방법이 없어 고칠 수 없는 타입으로 둔다(위 설명) */
	@Override
	protected boolean isEditableType(int typeCode) {
		if (typeCode == Types.CLOB || typeCode == Types.NCLOB) return false;
		return super.isEditableType(typeCode);
	}
}
