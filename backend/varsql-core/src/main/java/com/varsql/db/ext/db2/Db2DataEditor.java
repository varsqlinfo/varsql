package com.varsql.db.ext.db2;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;

/**
 * 테이블 데이터 수정 — DB2 : primary key → 모든 컬럼 순서로 행을 가리킨다(기본 설정).
 * 행 식별자(RID 등)는 실제 DB2 에서 확인하지 못해 쓰지 않는다.
 */
public class Db2DataEditor extends AbstractTableDataEditor {

	public Db2DataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		// 기본 설정으로 동작한다. 이 DB 만의 값이 필요하면 setConfig(TableDataEditConfig.builder()...build()) 로 등록한다.
		// 버전별로 다르면 setConfig(DBVersionInfo.builder(major, minor, patch).build(), 설정) — 그 버전 이하에 적용된다.
	}
}
