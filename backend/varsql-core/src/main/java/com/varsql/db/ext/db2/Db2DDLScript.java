package com.varsql.db.ext.db2;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;

/**
 * DB2 DDL. 공통 템플릿(db/template/ddl/other.xml)과 시스템 카탈로그 조회(db/ext/db2Mapper.xml)로 만든다.
 */
public class Db2DDLScript extends MapperObjectDDLScript {

	public Db2DDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}
}
