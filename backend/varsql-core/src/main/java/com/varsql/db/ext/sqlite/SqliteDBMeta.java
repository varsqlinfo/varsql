package com.varsql.db.ext.sqlite;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.servicemenu.ObjectTypeTabInfo;
import com.varsql.core.db.valueobject.ServiceObject;

/**
 * SQLite 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타로, 인덱스 · 트리거는 sqlite_master 와 pragma 함수 조회(db/ext/sqliteMapper.xml)로 읽는다.
 * 함수 · 프로시저 · 시퀀스는 SQLite 에 없어 메뉴에 두지 않는다.
 */
public class SqliteDBMeta extends MapperObjectDBMeta {

	public SqliteDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory
			, new ServiceObject[] {
				new ServiceObject(DBObjectType.TABLE)
				, new ServiceObject(DBObjectType.VIEW)
				, new ServiceObject(DBObjectType.INDEX)
				, new ServiceObject(DBObjectType.TRIGGER, false, ObjectTypeTabInfo.MetadataTab.INFO, ObjectTypeTabInfo.MetadataTab.DDL)
			}
		);
	}
}
