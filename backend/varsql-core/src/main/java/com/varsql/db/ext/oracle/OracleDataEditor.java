package com.varsql.db.ext.oracle;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;

/**
 * 테이블 데이터 수정 — Oracle : ROWID 로 행을 가리킨다(primary key 가 없어도 한 행만 고친다).
 * ROWID 는 행이 옮겨지면(파티션 키 변경, 테이블 재구성) 바뀐다. 그때는 반영 건수가 0 이 되어 전체를 되돌린다.
 */
public class OracleDataEditor extends AbstractTableDataEditor {

	public OracleDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder()
			.rowIdSelect("ROWIDTOCHAR({alias}.ROWID)")
			.rowIdWhere("ROWID = CHARTOROWID(?)")
			.build());
	}
}
