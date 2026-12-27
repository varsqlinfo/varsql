package com.varsql.db.ext.h2;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;
import com.varsql.core.db.dataedit.TableDataEditConfig.RowIdBind;

/**
 * 테이블 데이터 수정 — H2 : _ROWID_ 로 행을 가리킨다.
 */
public class H2DataEditor extends AbstractTableDataEditor {

	public H2DataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder()
			.rowIdSelect("{alias}._ROWID_")
			.rowIdWhere("_ROWID_ = ?")
			.rowIdBind(RowIdBind.LONG)
			.build());
	}
}
