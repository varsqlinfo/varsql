package com.varsql.db.ext.sqlite;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;

/**
 * 테이블 데이터 수정 — SQLite : 행 식별자를 쓰지 않고 primary key → 모든 컬럼 순서로 행을 가리킨다(기본 설정).
 * rowid 는 WITHOUT ROWID 테이블에 없어 쓰지 않는다.
 */
public class SqliteDataEditor extends AbstractTableDataEditor {

	public SqliteDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		// 기본 설정으로 동작한다. 이 DB 만의 값이 필요하면 setConfig(TableDataEditConfig.builder()...build()) 로 등록한다.
	}
}
