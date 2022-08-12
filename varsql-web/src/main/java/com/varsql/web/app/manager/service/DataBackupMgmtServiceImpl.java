package com.varsql.web.app.manager.service;
import java.lang.reflect.InvocationTargetException;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.data.domain.Page;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.servicemenu.ObjectType;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.scheduler.JobScheduleRequestDTO;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.scheduler.JobScheduleEntity;
import com.varsql.web.model.id.generator.AppUUIDGenerator;
import com.varsql.web.model.mapper.scheduler.JobScheduleMapper;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.scheduler.JobScheduleEntityRepository;
import com.varsql.web.util.DatabaseUtils;
import com.varsql.web.util.VarsqlBeanUtils;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.app.beans.SearchParameter;
import com.vartech.common.constants.RequestResultCode;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.utils.VartechUtils;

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

	final private JobScheduleEntityRepository jobScheduleEntityRepository;  
	
	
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
		Page<JobScheduleEntity> result = jobScheduleEntityRepository.findByJobNameContaining(searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter));
		return VarsqlUtils.getResponseResult(result, searchParameter, JobScheduleMapper.INSTANCE);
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
	 * @return
	 */
	public ResponseResult findDetailInfo(String jobUid) {
		JobScheduleEntity entity = jobScheduleEntityRepository.findByJobUid(jobUid);
		
		if(entity == null) {
			return ResponseResult.builder().resultCode((RequestResultCode.NOT_FOUND))
					.message("job schedule info not found : "+ jobUid).build();
		}
		
		return VarsqlUtils.getResponseResultItemOne(JobScheduleMapper.INSTANCE.toDto(entity));
	}

	public ResponseResult save(JobScheduleRequestDTO dto){
		
		ResponseResult resultObject = new ResponseResult();
		
		String jobUid =  dto.getJobUid();
		
		JobScheduleEntity entity;
		if(StringUtils.isBlank(jobUid)) {
			entity = dto.toEntity();
			entity.setJobUid(VartechUtils.generateUUID());
			// TO DO 잡 등록 처리 
			
			
		}else {
			entity = jobScheduleEntityRepository.findByJobUid(jobUid);
			if(entity == null) {
				
				resultObject.setResultCode(RequestResultCode.NOT_FOUND);
				resultObject.setMessage("job schedule info not found : "+ jobUid);
				return resultObject;
			}
			
			entity.setJobData(dto.getJobName());
			entity.setCronExpression(dto.getCronExpression());
			entity.setJobData(dto.getJobData());
			entity.setJobDescription(dto.getJobDescription());
		}
		
		logger.debug("job schedule info : {}", entity);
		
		jobScheduleEntityRepository.save(entity);
		
		resultObject.setItemOne(Integer.valueOf(1));
		
		return resultObject;
	}
	
	/**
	 * job 정보 삭제.
	 *
	 * @method : delete
	 * @param jobUid
	 * @return
	 */
	public ResponseResult delete(String jobUid) {
		logger.debug("delete job schedule uid : {}", jobUid);
		JobScheduleEntity entity = jobScheduleEntityRepository.findByJobUid(jobUid);
		
		if(entity == null) {
			return ResponseResult.builder()
					.resultCode(RequestResultCode.NOT_FOUND)
					.message("job schedule info not found : "+ jobUid)
					.build();
		}
		
		jobScheduleEntityRepository.delete(entity);
		
		return VarsqlUtils.getResponseResultItemOne(Integer.valueOf(1));
		
	}

	
}