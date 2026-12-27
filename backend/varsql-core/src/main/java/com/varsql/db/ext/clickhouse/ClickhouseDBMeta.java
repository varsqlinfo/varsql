package com.varsql.db.ext.clickhouse;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.valueobject.ServiceObject;

/**
 * ClickHouse 메타 정보.
 * 테이블 / 뷰를 JDBC 표준 메타로 읽는다. DB(database)가 스키마 자리에 들어간다.
 * 인덱스 · 트리거 · 시퀀스 · 프로시저는 ClickHouse 에 없어 메뉴에 두지 않는다.
 */
public class ClickhouseDBMeta extends MapperObjectDBMeta {

	public ClickhouseDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory
			, new ServiceObject[] {
				new ServiceObject(DBObjectType.TABLE)
				, new ServiceObject(DBObjectType.VIEW)
			}
		);
	}
}
