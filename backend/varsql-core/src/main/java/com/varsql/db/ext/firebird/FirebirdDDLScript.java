package com.varsql.db.ext.firebird;

import java.util.List;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLInfo;

/**
 * Firebird DDL. 공통 템플릿(db/template/ddl/other.xml)과 시스템 테이블 조회(db/ext/firebirdMapper.xml)로 만든다.
 * 인덱스는 스키마가 없어 "스키마.테이블" 형식의 템플릿 대신 조회 결과를 그대로 쓴다.
 */
public class FirebirdDDLScript extends MapperObjectDDLScript {

	public FirebirdDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}

	@Override
	public List<DDLInfo> getIndexs(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		return sourceDdl(dataParamInfo, ddlOption, "indexSource", "DROP INDEX", objNames);
	}
}
