package com.varsql.db.ext.firebird;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;

/**
 * 테이블 데이터 수정 — Firebird : 행 식별자를 쓰지 않고 primary key → 모든 컬럼 순서로 행을 가리킨다.
 * Firebird 5 까지는 스키마가 없어 "계정.테이블" 로 쓰면 실행되지 않는다(Procedure unknown). 테이블 이름만 쓴다.
 */
public class FirebirdDataEditor extends AbstractTableDataEditor {

	public FirebirdDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder().schemaQualified(false).build());
	}
}
