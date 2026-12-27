package com.varsql.db.ext.db2;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;

/**
 * DB2 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타(DatabaseMetaData)로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는
 * 시스템 카탈로그 조회(db/ext/db2Mapper.xml)로 읽는다.
 */
public class Db2DBMeta extends MapperObjectDBMeta {

	public Db2DBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
