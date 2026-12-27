package com.varsql.db.ext.sqlserver;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;

/**
 * 테이블 데이터 수정 — SQL Server : 쓸 수 있는 행 식별자가 없어 primary key → 모든 컬럼 순서로 행을 가리킨다(기본 설정).
 */
public class SqlserverDataEditor extends AbstractTableDataEditor {

	public SqlserverDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		// 기본 설정으로 동작한다. 이 DB 만의 값이 필요하면 setConfig(TableDataEditConfig.builder()...build()) 로 등록한다.
		// 버전별로 다르면 setConfig(DBVersionInfo.builder(major, minor, patch).build(), 설정) — 그 버전 이하에 적용된다.
	}
}
