package com.varsql.web.app.manager.service;
import java.sql.SQLException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.util.DatabaseUtils;
import com.daracl.common.app.beans.ResponseResult;
import java.util.HashMap;
import java.util.Map;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.constants.ResultStatusCode;

import lombok.RequiredArgsConstructor;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: DbDiffServiceImpl.java
* @DESC		: db 비교
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 1. 23. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
@RequiredArgsConstructor
public class DbDiffServiceImpl{

	/** objectTypeList 응답 metadata 의 database(schema) 목록 key */
	public static final String SCHEMA_INFO_KEY = "schemaInfo";

	private final Logger logger = LoggerFactory.getLogger(DbDiffServiceImpl.class);

	private final DBConnectionEntityRepository  dbConnectionEntityRepository;

	/**
	 *
	 * @Method Name  : objectTypeList
	 * @Method 설명 : db object type list (table , view 등등)
	 * @작성자   : ytkim
	 * @작성일   : 2019. 1. 2.
	 * @변경이력  :
	 * @param vconnid
	 * @return
	 * @throws SQLException
	 */
	public ResponseResult objectTypeList(String vconnid) throws SQLException {
		
		logger.debug("vconnid : {}",vconnid);

		DBConnectionEntity vtConnRVO = dbConnectionEntityRepository.findByVconnid(vconnid);

		if(vtConnRVO==null){
			return VarsqlUtils.failResult(ResultStatusCode.ERROR);
		}

		String dbType = vtConnRVO.getDbTypeDriverProvider().getDbType();

		DBVenderType venderType = DBVenderType.getDBType(dbType);

		MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(venderType);

		DatabaseParamInfo param = DatabaseUtils.dbConnectionEntityToDatabaseParamInfo(vtConnRVO);

		// body.list: 서비스 메뉴, body.metadata.schemaInfo: database(또는 schema) 목록
		Map<String, Object> metadata = new HashMap<>();
		if(venderType.isUseDatabaseName()) {
			metadata.put(SCHEMA_INFO_KEY, dbMetaEnum.getDatabases(param));
		}else {
			metadata.put(SCHEMA_INFO_KEY, dbMetaEnum.getSchemas(param));
		}

		return ResponseResult.list(dbMetaEnum.getServiceMenu(), null, metadata);
	}

}