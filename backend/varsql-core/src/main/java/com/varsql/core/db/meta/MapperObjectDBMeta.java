package com.varsql.core.db.meta;

import java.util.List;

import org.apache.ibatis.session.SqlSession;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.DBVersionInfo;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.db.mybatis.handler.resultset.IndexInfoHandler;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.servicemenu.ObjectTypeTabInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.IndexInfo;
import com.varsql.core.db.valueobject.ObjectInfo;
import com.varsql.core.db.valueobject.ServiceObject;

/**
 * 테이블 / 뷰는 JDBC 표준 메타(AbstractDBMeta 의 공통 구현)로 읽고,
 * 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는 DB 별 매퍼(db/ext/{db}Mapper.xml)의 시스템 카탈로그 조회로 읽는 메타.
 *
 * 매퍼에 있어야 하는 id :
 * functionList, procedureList, objectMetadataList, indexList, indexMetadata,
 * triggerList, triggerMetadata, sequenceList, sequenceMetadata
 * (DDL 용 id 는 MapperObjectDDLScript 참고)
 */
public abstract class MapperObjectDBMeta extends AbstractDBMeta {

	protected MapperObjectDBMeta(MetaControlBean dbInstanceFactory) {
		this(dbInstanceFactory
			, new ServiceObject[] {
				new ServiceObject(DBObjectType.TABLE)
				, new ServiceObject(DBObjectType.VIEW)
				, new ServiceObject(DBObjectType.FUNCTION)
				, new ServiceObject(DBObjectType.PROCEDURE)
				, new ServiceObject(DBObjectType.INDEX)
				, new ServiceObject(DBObjectType.TRIGGER, false, ObjectTypeTabInfo.MetadataTab.INFO, ObjectTypeTabInfo.MetadataTab.DDL)
				, new ServiceObject(DBObjectType.SEQUENCE, false, ObjectTypeTabInfo.MetadataTab.INFO, ObjectTypeTabInfo.MetadataTab.DDL)
			}
		);
	}

	/** 메뉴가 다른 DB 용 (예 : 함수 · 프로시저 · 시퀀스가 없는 SQLite). 메뉴에 없는 객체의 매퍼 id 는 없어도 된다 */
	protected MapperObjectDBMeta(MetaControlBean dbInstanceFactory, ServiceObject[] serviceObjectArr) {
		super(dbInstanceFactory, serviceObjectArr);
	}

	/** 버전 정보(기본 커넥션 옵션 포함)를 따로 주는 DB 용 (예 : ClickHouse) */
	protected MapperObjectDBMeta(MetaControlBean dbInstanceFactory, ServiceObject[] serviceObjectArr, DBVersionInfo[] versionArr) {
		super(dbInstanceFactory, serviceObjectArr, versionArr);
	}

	protected <T> List<T> selectList(DatabaseParamInfo dataParamInfo, String queryId) {
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList(queryId, dataParamInfo);
		}
	}

	@Override
	public List<ObjectInfo> getFunctions(DatabaseParamInfo dataParamInfo) throws Exception {
		return selectList(dataParamInfo, "functionList");
	}

	@Override
	public List<ObjectInfo> getFunctionMetadata(DatabaseParamInfo dataParamInfo, String... functionNames) throws Exception {
		setObjectNameList(dataParamInfo, functionNames);
		dataParamInfo.setObjectType(DBObjectType.FUNCTION.getObjectTypeId());
		return selectList(dataParamInfo, "objectMetadataList");
	}

	@Override
	public List<ObjectInfo> getProcedures(DatabaseParamInfo dataParamInfo) throws Exception {
		return selectList(dataParamInfo, "procedureList");
	}

	@Override
	public List<ObjectInfo> getProcedureMetadata(DatabaseParamInfo dataParamInfo, String... procedureNames) throws Exception {
		setObjectNameList(dataParamInfo, procedureNames);
		dataParamInfo.setObjectType(DBObjectType.PROCEDURE.getObjectTypeId());
		return selectList(dataParamInfo, "objectMetadataList");
	}

	@Override
	public List getIndexs(DatabaseParamInfo dataParamInfo) throws Exception {
		return selectList(dataParamInfo, "indexList");
	}

	@Override
	public List<IndexInfo> getIndexMetadata(DatabaseParamInfo dataParamInfo, String... indexNames) throws Exception {
		IndexInfoHandler handler = new IndexInfoHandler(dbInstanceFactory.getDataTypeImpl());

		setObjectNameList(dataParamInfo, indexNames);

		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			sqlSession.select("indexMetadata", dataParamInfo, handler);
		}

		return handler.getIndexInfoList();
	}

	@Override
	public List getTriggers(DatabaseParamInfo dataParamInfo) throws Exception {
		return selectList(dataParamInfo, "triggerList");
	}

	@Override
	public List getTriggerMetadata(DatabaseParamInfo dataParamInfo, String... triggerNames) throws Exception {
		setObjectNameList(dataParamInfo, triggerNames);
		return selectList(dataParamInfo, "triggerMetadata");
	}

	@Override
	public List getSequences(DatabaseParamInfo dataParamInfo) throws Exception {
		return selectList(dataParamInfo, "sequenceList");
	}

	@Override
	public List getSequenceMetadata(DatabaseParamInfo dataParamInfo, String... sequenceNames) throws Exception {
		setObjectNameList(dataParamInfo, sequenceNames);
		return selectList(dataParamInfo, "sequenceMetadata");
	}
}
