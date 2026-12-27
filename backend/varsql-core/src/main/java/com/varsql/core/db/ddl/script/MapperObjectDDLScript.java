package com.varsql.core.db.ddl.script;

import java.util.ArrayList;
import java.util.List;

import org.apache.ibatis.session.SqlSession;

import com.daracl.common.utils.StringUtils;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLInfo;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.sql.DDLTemplateCode;
import com.varsql.core.sql.template.DDLTemplateFactory;

/**
 * 공통 템플릿(db/template/ddl/other.xml)과 DB 별 매퍼(db/ext/{db}Mapper.xml)로 DDL 을 만든다.
 *
 * 매퍼에 있어야 하는 id :
 * viewScript, functionScript, procedureScript, triggerScript(글), sequenceScript(한 줄 : objectName, increment, minValue, maxValue),
 * indexScript(컬럼마다 한 줄 : tableName, objectName, columnName, ordinalPosition, ascOrDesc(ASC / DESC), type(UQ 면 unique))
 */
public abstract class MapperObjectDDLScript extends AbstractDDLScript {

	protected MapperObjectDDLScript(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory, DBVenderType.OTHER);
	}

	/**
	 * 뷰 DDL. 카탈로그가 create view 문 전체를 돌려주는 DB(DB2, Derby)는 그대로 쓰고,
	 * 조회 문만 돌려주는 DB(HSQLDB)는 템플릿으로 "CREATE VIEW 이름 as" 를 붙인다.
	 */
	@Override
	public List<DDLInfo> getViews(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		List<DDLInfo> reval = new ArrayList<DDLInfo>();

		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			for (String name : objNames) {
				DDLInfo ddlInfo = new DDLInfo();
				ddlInfo.setName(name);
				dataParamInfo.setObjectName(name);

				StringBuilder source = new StringBuilder();
				List<String> srcList = sqlSession.selectList("viewScript", dataParamInfo);
				for (String src : srcList) {
					if (src != null) source.append(src);
				}
				String sourceText = StringUtils.trim(source.toString());

				if (sourceText.regionMatches(true, 0, "create", 0, 6)) {
					StringBuilder script = new StringBuilder();
					if (ddlOption != null && ddlOption.isAddDropClause()) {
						script.append("/* DROP VIEW ").append(name).append("; */\n\n");
					}
					ddlInfo.setCreateScript(script.append(sourceText).toString());
				} else {
					DDLTemplateParam param = getDefaultTemplateParam(ddlOption, dataParamInfo, null);
					param.setSourceText(sourceText);
					ddlInfo.setCreateScript(DDLTemplateFactory.getInstance().render(this.dbType, DDLTemplateCode.VIEW.create, param));
				}
				reval.add(ddlInfo);
			}
		}

		return reval;
	}

	@Override
	public List<DDLInfo> getIndexs(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String... objNames) throws Exception {
		List<DDLInfo> reval = new ArrayList<DDLInfo>();

		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			for (String name : objNames) {
				DDLInfo ddlInfo = new DDLInfo();
				ddlInfo.setName(name);
				dataParamInfo.setObjectName(name);

				DDLTemplateParam param = getDefaultTemplateParam(ddlOption, dataParamInfo, indexScriptRows(sqlSession, dataParamInfo));
				ddlInfo.setCreateScript(DDLTemplateFactory.getInstance().render(this.dbType, DDLTemplateCode.INDEX.create, param));

				reval.add(ddlInfo);
			}
		}

		return reval;
	}

	/**
	 * 카탈로그가 돌려주는 글(생성 문 전체)을 그대로 DDL 로 쓴다. 템플릿의 "스키마.테이블" 형식이 맞지 않는 DB 용.
	 *
	 * @param queryId 글을 돌려주는 매퍼 id (여러 줄이면 이어 붙인다)
	 * @param dropKeyword drop 주석에 쓸 말 (예 : DROP INDEX)
	 */
	protected List<DDLInfo> sourceDdl(DatabaseParamInfo dataParamInfo, DDLCreateOption ddlOption, String queryId, String dropKeyword, String... objNames) {
		List<DDLInfo> reval = new ArrayList<DDLInfo>();

		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			for (String name : objNames) {
				DDLInfo ddlInfo = new DDLInfo();
				ddlInfo.setName(name);
				dataParamInfo.setObjectName(name);

				StringBuilder script = new StringBuilder();
				if (ddlOption != null && ddlOption.isAddDropClause()) {
					script.append("/* ").append(dropKeyword).append(" ").append(name).append("; */\n\n");
				}
				List<String> srcList = sqlSession.selectList(queryId, dataParamInfo);
				for (String src : srcList) {
					if (src != null) script.append(src);
				}
				ddlInfo.setCreateScript(StringUtils.trim(script.toString()));
				reval.add(ddlInfo);
			}
		}

		return reval;
	}

	/** 인덱스 DDL 의 컬럼 줄. 카탈로그 조회만으로 만들 수 없는 DB 는 재정의한다 */
	protected List<?> indexScriptRows(SqlSession sqlSession, DatabaseParamInfo dataParamInfo) throws Exception {
		return sqlSession.selectList("indexScript", dataParamInfo);
	}
}
