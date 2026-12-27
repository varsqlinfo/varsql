package com.varsql.db.ext.altibase;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;

/**
 * Altibase DDL. 공통 템플릿(db/template/ddl/other.xml)과 시스템 카탈로그 조회(db/ext/altibaseMapper.xml)로 만든다.
 * 주의 : 실제 Altibase 서버에서 확인하지 못했다(2026-12-26).
 */
public class AltibaseDDLScript extends MapperObjectDDLScript {

	public AltibaseDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
