package com.varsql.core.db.dataedit;

import com.varsql.core.db.MetaControlBean;

/**
 * DB 별 처리기(XxxDataEditor)를 등록하지 않은 DB 가 쓰는 데이터 수정 처리기.
 * 기본 설정으로 동작한다 : 행 식별자 없이 primary key → 모든 컬럼 순서로 행을 찾는다.
 */
public class TableDataEditorOther extends AbstractTableDataEditor {
	public TableDataEditorOther(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
