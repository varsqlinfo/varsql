package com.varsql.db.ext.derby;

import java.util.Collections;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.session.SqlSession;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.ddl.script.MapperObjectDDLScript;
import com.varsql.core.db.valueobject.DatabaseParamInfo;

/**
 * Derby DDL. 공통 템플릿(db/template/ddl/other.xml)과 시스템 카탈로그 조회(db/ext/derbyMapper.xml)로 만든다.
 */
public class DerbyDDLScript extends MapperObjectDDLScript {

	public DerbyDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}

	/** 인덱스 컬럼은 카탈로그에 컬럼 번호로만 있어 JDBC 의 getIndexInfo 로 읽는다 */
	@Override
	protected List<?> indexScriptRows(SqlSession sqlSession, DatabaseParamInfo dataParamInfo) throws Exception {
		List<Map<String, Object>> indexTables = sqlSession.selectList("indexTableOne", dataParamInfo);
		if (indexTables.isEmpty()) return Collections.emptyList();

		return DerbyDBMeta.indexColumns(sqlSession.getConnection(), dataParamInfo.getSchema(), String.valueOf(indexTables.get(0).get("TABLE_NAME")), dataParamInfo.getObjectName());
	}
}
