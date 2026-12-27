package com.varsql.db.ext.firebird;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;

/**
 * Firebird 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는 시스템 테이블(RDB$...) 조회(db/ext/firebirdMapper.xml)로 읽는다.
 * Firebird 5 까지는 스키마가 없다. 접속 계정 이름이 스키마 자리에 들어가지만 조회 조건으로 쓰지 않는다.
 */
public class FirebirdDBMeta extends MapperObjectDBMeta {

	public FirebirdDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
