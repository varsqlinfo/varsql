package com.varsql.db.ext.mysql;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.AbstractTableDataEditor;
import com.varsql.core.db.dataedit.TableDataEditConfig;
import com.varsql.core.db.dataedit.TableDataEditConfig.PrimaryKeyLookup;

/**
 * 테이블 데이터 수정 — MySQL : 행 식별자가 없어 primary key → 모든 컬럼 순서로 행을 가리킨다.
 * 이름은 ` 로 감싸고(ANSI_QUOTES 설정과 관계없이), DB 이름이 JDBC 의 catalog 자리에 들어간다.
 */
public class MysqlDataEditor extends AbstractTableDataEditor {

	public MysqlDataEditor(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
		setConfig(TableDataEditConfig.builder()
			.identifierQuote("`")
			.primaryKeyLookup(PrimaryKeyLookup.CATALOG)
			.build());
	}
}
