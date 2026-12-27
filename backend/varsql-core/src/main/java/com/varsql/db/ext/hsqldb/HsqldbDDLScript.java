package com.varsql.db.ext.hsqldb;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;

/**
 * HSQLDB DDL. 공통 템플릿(db/template/ddl/other.xml)과 시스템 카탈로그 조회(db/ext/hsqldbMapper.xml)로 만든다.
 */
public class HsqldbDDLScript extends MapperObjectDDLScript {

	public HsqldbDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
