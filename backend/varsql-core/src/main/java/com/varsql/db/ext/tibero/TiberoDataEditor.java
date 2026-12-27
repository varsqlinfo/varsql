package com.varsql.db.ext.tibero;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;

/**
 * 테이블 데이터 수정 — Tibero : Oracle 과 같이 ROWID 로 행을 가리킨다.
 */
public class TiberoDataEditor extends AbstractTableDataEditor {

	public TiberoDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder()
			.rowIdSelect("ROWIDTOCHAR({alias}.ROWID)")
			.rowIdWhere("ROWID = CHARTOROWID(?)")
			.build());
	}
}
