package com.varsql.db.ext.altibase;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;

/**
 * Altibase 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는 시스템 카탈로그(SYSTEM_.SYS_...) 조회(db/ext/altibaseMapper.xml)로 읽는다.
 * 주의 : 실제 Altibase 서버에서 확인하지 못했다(도커 이미지가 라이선스 없이는 기동되지 않는다, 2026-12-26).
 */
public class AltibaseDBMeta extends MapperObjectDBMeta {

	public AltibaseDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
