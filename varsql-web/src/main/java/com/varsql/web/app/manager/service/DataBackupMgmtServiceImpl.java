package com.varsql.web.app.manager.service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.servicemenu.ObjectType;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.scheduler.TriggersEntity;
import com.varsql.web.model.mapper.scheduler.JobResponseMapper;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.scheduler.TriggersEntityRepository;
import com.varsql.web.util.DatabaseUtils;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.app.beans.SearchParameter;
import com.vartech.common.constants.RequestResultCode;
import com.vartech.common.utils.StringUtils;

import lombok.RequiredArgsConstructor;

/**
 *
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: ManagerServiceImpl.java
* @DESC		: manager 서비스
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2017. 12. 1. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
@RequiredArgsConstructor
public class DataBackupMgmtServiceImpl extends AbstractService{
	
	private final Logger logger = LoggerFactory.getLogger(DataBackupMgmtServiceImpl.class);
	
	final private DBConnectionEntityRepository  dbConnectionEntityRepository;

	final private TriggersEntityRepository triggersEntityRepository;  
	
	
	@Autowired
	@Qualifier(ResourceConfigConstants.APP_PASSWORD_ENCODER)
	private PasswordEncoder passwordEncoder;

	/**
	 * 목록보기
	 *
	 * @method : findDataBackupJobList
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult findDataBackupJobList(SearchParameter searchParameter) {
		Page<TriggersEntity> result = triggersEntityRepository.findByJobName(searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter, Sort.by(TriggersEntity.JOB_GROUP, TriggersEntity.JOB_NAME)));
		return VarsqlUtils.getResponseResult(result, searchParameter, JobResponseMapper.INSTANCE);
	}
	
	public ResponseResult dataObjectList(String vconnid) {
		
		ResponseResult resultObject = new ResponseResult();
		
		DBConnectionEntity dbConnectionEntity = dbConnectionEntityRepository.findByVconnid(vconnid);

		if(dbConnectionEntity==null){
			resultObject.setResultCode(RequestResultCode.ERROR);
			resultObject.setMessage("connection info not found : "+ vconnid);
			return resultObject; 
		}else{
			DatabaseParamInfo dpi = DatabaseUtils.dbConnectionEntityToDatabaseParamInfo(dbConnectionEntity);
			dpi.setSchema(dbConnectionEntity.getVdbschema());
			dpi.setObjectType(ObjectType.TABLE.getObjectTypeId());

			MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(dbConnectionEntity.getDbTypeDriverProvider().getDbType());
			resultObject.setItemList(dbMetaEnum.getDBObjectList(ObjectType.TABLE.getObjectTypeId(), dpi));
		}

		return resultObject;
	}
	
	/**
	 * 상세보기.
	 *
	 * @method : findDetailInfo
	 * @param jobName
	 * @param jobGroup
	 * @param type
	 * @return
	 */
	public ResponseResult findDetailInfo(String jobName, String jobGroup, String type) {
		// TODO Auto-generated method stub
		return null;
	}

	
}