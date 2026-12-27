package com.varsql.db.ext.postgresql;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;

/**
 * 테이블 데이터 수정 — PostgreSQL : ctid 로 행을 가리킨다.
 * ctid 는 그 행을 고칠 때마다 바뀐다. 반영한 뒤에는 화면이 다시 조회해서 새 ctid 를 받는다.
 */
public class PostgresqlDataEditor extends AbstractTableDataEditor {

	public PostgresqlDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder()
			.rowIdSelect("CAST({alias}.ctid AS text)")
			.rowIdWhere("ctid = CAST(? AS tid)")
			.build());
	}
}
