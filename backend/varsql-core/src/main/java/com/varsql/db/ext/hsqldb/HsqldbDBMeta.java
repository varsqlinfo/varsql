package com.varsql.db.ext.hsqldb;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;

/**
 * HSQLDB 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타(DatabaseMetaData)로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는
 * 시스템 카탈로그 조회(db/ext/hsqldbMapper.xml)로 읽는다.
 */
public class HsqldbDBMeta extends MapperObjectDBMeta {

	public HsqldbDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
