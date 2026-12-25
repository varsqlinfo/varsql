package com.varsql.db.ext.mariadb;

import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.session.SqlSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.AbstractDBMeta;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.db.mybatis.handler.resultset.IndexInfoHandler;
import com.varsql.core.db.mybatis.handler.resultset.TableInfoHandler;
import com.varsql.core.db.mybatis.handler.resultset.TableInfoMysqlHandler;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.servicemenu.ObjectTypeTabInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.IndexInfo;
import com.varsql.core.db.valueobject.ObjectInfo;
import com.varsql.core.db.valueobject.SequenceInfo;
import com.varsql.core.db.valueobject.ServiceObject;
import com.varsql.core.db.valueobject.TableInfo;
import com.daracl.common.utils.DaraclUtils;


/**
 *
 * @FileName  : MariadbDBMeta.java
 * @프로그램 설명 : mariadb meta
 * @Date      : 2019. 7. 3.
 * @작성자      : ytkim
 * @변경이력 :
 */
public class MariadbDBMeta extends AbstractDBMeta{

	private final Logger logger = LoggerFactory.getLogger(MariadbDBMeta.class);

	public MariadbDBMeta(MetaControlBean dbInstanceFactory){
		super(dbInstanceFactory
			,new ServiceObject[] { 
				 new ServiceObject(DBObjectType.TABLE)
				, new ServiceObject(DBObjectType.VIEW)
				, new ServiceObject(DBObjectType.FUNCTION)
				, new ServiceObject(DBObjectType.INDEX)
				, new ServiceObject(DBObjectType.PROCEDURE)
				, new ServiceObject(DBObjectType.SEQUENCE, false,ObjectTypeTabInfo.MetadataTab.INFO ,ObjectTypeTabInfo.MetadataTab.DDL)
				, new ServiceObject(DBObjectType.TRIGGER,false,ObjectTypeTabInfo.MetadataTab.INFO ,ObjectTypeTabInfo.MetadataTab.DDL)
			}
		);
	}

	@Override
	public List getVersion(DatabaseParamInfo dataParamInfo)  {
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("dbSystemView", dataParamInfo);
		}
	}
	
	@Override
	public List<String> getSchemas(DatabaseParamInfo dataParamInfo) throws SQLException {
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("schemaList", dataParamInfo);
		}
	}

	@Override
	public List<TableInfo> getTables(DatabaseParamInfo dataParamInfo) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("tableList", dataParamInfo);
		}
	}

	@Override
	public List<TableInfo> getTableMetadata(DatabaseParamInfo dataParamInfo,String... tableNames) throws Exception {
		logger.debug("getTableMetadata {}  tableArr :: {}", dataParamInfo, tableNames);
		return tableAndColumnsInfo(dataParamInfo,"tableMetadata", tableNames);
	}

	@Override
	public List<TableInfo> getViews(DatabaseParamInfo dataParamInfo) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("viewList", dataParamInfo);
		}
	}
	@Override
	public List<TableInfo> getViewMetadata(DatabaseParamInfo dataParamInfo,String... viewNames) throws Exception	{
		return tableAndColumnsInfo(dataParamInfo,"viewMetadata" ,viewNames);
	}

	@Override
	public List<ObjectInfo> getProcedures(DatabaseParamInfo dataParamInfo) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("procedureList", dataParamInfo);
		}
	}

	@Override
	public List<ObjectInfo> getProcedureMetadata(DatabaseParamInfo dataParamInfo, String... procedureNames) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		setObjectNameList(dataParamInfo, procedureNames);
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("objectMetadataList", dataParamInfo);
		}
	}

	@Override
	public List<ObjectInfo> getFunctions(DatabaseParamInfo dataParamInfo) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("functionList", dataParamInfo);
		}
	}
	@Override
	public List<ObjectInfo> getFunctionMetadata(DatabaseParamInfo dataParamInfo, String... functionNames) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		setObjectNameList(dataParamInfo, functionNames);
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("objectMetadataList", dataParamInfo);
		}
	}


	@Override
	public List getIndexs(DatabaseParamInfo dataParamInfo) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("indexList", dataParamInfo);
		}
	}
	@Override
	public List<IndexInfo> getIndexMetadata(DatabaseParamInfo dataParamInfo, String... indexNames) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());

		IndexInfoHandler handler = new IndexInfoHandler(dbInstanceFactory.getDataTypeImpl());

		setObjectNameList(dataParamInfo, indexNames);
		
		try(SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());){
			sqlSession.select("indexMetadata" ,dataParamInfo , handler);
		}

		return handler.getIndexInfoList();
	}

	@Override
	public List getTriggers(DatabaseParamInfo dataParamInfo){
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("triggerList", dataParamInfo);
		}
	}

	@Override
	public List getTriggerMetadata(DatabaseParamInfo dataParamInfo, String... triggerNames) throws Exception {
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());
		setObjectNameList(dataParamInfo, triggerNames);
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("triggerMetadata", dataParamInfo);
		}
	}

	/**
	 * sequence 목록 (MariaDB 10.3 이상).
	 * 스키마 이름은 대문자로 바꾸지 않는다. 상세 조회에서 `스키마`.`이름` 으로 직접 조회하는데,
	 * Linux 의 MariaDB 는 DB 이름의 대소문자를 구분한다.
	 */
	@Override
	public List<ObjectInfo> getSequences(DatabaseParamInfo dataParamInfo) throws Exception {
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			return sqlSession.selectList("sequenceList", dataParamInfo);
		}
	}

	/**
	 * sequence 상세. 값(증가값·최소·최대 등)은 sequence 를 직접 조회해야 나오므로 하나씩 조회한다.
	 * 실제 sequence 로 확인된 이름만 조회한다.
	 */
	@Override
	public List getSequenceMetadata(DatabaseParamInfo dataParamInfo, String... sequenceNames) throws Exception {
		setObjectNameList(dataParamInfo, sequenceNames);

		List<SequenceInfo> reval = new ArrayList<>();
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			List<ObjectInfo> sequenceList = sqlSession.selectList("sequenceList", dataParamInfo);

			for (ObjectInfo sequence : sequenceList) {
				dataParamInfo.setObjectName(sequence.getName());
				SequenceInfo info = sqlSession.selectOne("sequenceMetadata", dataParamInfo);
				if (info != null) {
					reval.add(info);
				}
			}
		}
		return reval;
	}

	private List<TableInfo> tableAndColumnsInfo (DatabaseParamInfo dataParamInfo, String queryId, String... names){
		dataParamInfo.setSchema(dataParamInfo.getSchema().toUpperCase());

		setObjectNameList(dataParamInfo, names);
		TableInfoMysqlHandler tableInfoMysqlHandler;
		
		logger.debug("tableAndColumnsInfo {} ",DaraclUtils.reflectionToString(dataParamInfo));

		try(SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());){

			if("viewMetadata".equals(queryId)){
				tableInfoMysqlHandler = new TableInfoMysqlHandler(dbInstanceFactory.getDataTypeImpl(), sqlSession.selectList("viewList" ,dataParamInfo));
			}else{
				tableInfoMysqlHandler = new TableInfoMysqlHandler(dbInstanceFactory.getDataTypeImpl(), sqlSession.selectList("tableList" ,dataParamInfo));
	
				if(tableInfoMysqlHandler.getTableNameList() !=null  && tableInfoMysqlHandler.getTableNameList().size() > 0){
					dataParamInfo.addCustom(OBJECT_NAME_LIST_KEY, tableInfoMysqlHandler.getTableNameList());
				}
			}
	
			sqlSession.select(queryId ,dataParamInfo, tableInfoMysqlHandler);
		}

		return tableInfoMysqlHandler.getTableInfoList();
	}

	@Override
	public <T>T getExtensionMetadata(DatabaseParamInfo dataParamInfo, String serviceName, Map param) throws Exception {
		return null;
	}
}
