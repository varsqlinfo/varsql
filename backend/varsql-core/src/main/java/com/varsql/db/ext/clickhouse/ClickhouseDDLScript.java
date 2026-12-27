package com.varsql.db.ext.clickhouse;

import java.util.List;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLInfo;

/**
 * ClickHouse DDL. system.tables 의 create_table_query 를 그대로 쓴다(db/ext/clickhouseMapper.xml).
 */
public class ClickhouseDDLScript extends MapperObjectDDLScript {

	public ClickhouseDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}

	@Override
	public List<DDLInfo> getTables(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		return sourceDdl(dataParamInfo, ddlOption, "tableScript", "DROP TABLE", objNames);
	}
}
