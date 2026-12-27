package com.varsql.db.ext.clickhouse;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;

/**
 * 테이블 데이터 수정 — ClickHouse : 지원하지 않는다.
 * ClickHouse 는 트랜잭션(rollback)이 없고 primary key 가 행을 하나로 가리키지 않는다(정렬 키). UPDATE 도 ALTER TABLE ... UPDATE 로 비동기 처리된다.
 * 여러 행이 바뀌면 전체를 되돌린다는 데이터 수정의 약속을 지킬 수 없어 막아 둔다.
 */
public class ClickhouseDataEditor extends AbstractTableDataEditor {

	public ClickhouseDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.unsupported());
	}
}
