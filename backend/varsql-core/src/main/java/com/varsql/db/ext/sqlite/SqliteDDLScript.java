package com.varsql.db.ext.sqlite;

import java.util.List;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLInfo;

/**
 * SQLite DDL. sqlite_master 에 저장된 생성 문(sql 컬럼)을 그대로 쓴다(db/ext/sqliteMapper.xml).
 */
public class SqliteDDLScript extends MapperObjectDDLScript {

	public SqliteDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}

	@Override
	public List<DDLInfo> getTables(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		return sourceDdl(dataParamInfo, ddlOption, "tableScript", "DROP TABLE", objNames);
	}

	@Override
	public List<DDLInfo> getIndexs(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		return sourceDdl(dataParamInfo, ddlOption, "indexSource", "DROP INDEX", objNames);
	}
}
