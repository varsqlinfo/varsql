package com.varsql.web.app.manager.service;
import org.quartz.SchedulerException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.scheduler.JobDetailDTO;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.dto.scheduler.JobVO;
import com.varsql.web.model.entity.db.DBConnectionViewEntity;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.model.mapper.scheduler.JobMapper;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.db.DBConnectionViewEntityRepository;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.scheduler.job.DDLBackupJob;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.DaraclUtils;

import lombok.RequiredArgsConstructor;

/**
 * Data backup service
* 
* @fileName	: DataBackupMgmtServiceImpl.java
* @author	: ytkim
 */
@Service
@RequiredArgsConstructor
public class DDLBackupMgmtServiceImpl extends AbstractService{
	
	private final Logger logger = LoggerFactory.getLogger(DDLBackupMgmtServiceImpl.class);
	
	private final String DDL_BACKUP_JOB_GROUP = "DDL_BACKUP";
	
	private final DBConnectionViewEntityRepository dbConnectionViewEntityRepository;
	
	private final DBConnectionEntityRepository  dbConnectionEntityRepository;

	private final JobEntityRepository jobEntityRepository;

	private final ManagerDbAccessService managerDbAccessService;

	
	private final SchedulerMgmtServiceImpl schedulerMgmtServiceImpl;
	
	/**
	 * 목록보기
	 *
	 * @method : findDataBackupJobList
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult findDataBackupJobList(SearchParameter searchParameter) {
		Page<JobEntity> result = jobEntityRepository.findDbJobList(DDL_BACKUP_JOB_GROUP, searchParameter.getKeyword(), managerDbAccessService.manageableVconnids(), VarsqlUtils.convertSearchInfoToPage(searchParameter));
		return VarsqlUtils.getResponseResult(result, searchParameter, JobMapper.INSTANCE);
	}
	
	/**
	 * 
	 *
	 * @method : dataObjectList
	 * @param vconnid
	 * @return
	 */
	public ResponseResult dataObjectList(String vconnid) {
		
		ResponseResult resultObject = ResponseResult.ok();
		
		DatabaseInfo databaseInfo = dbConnectionEntityRepository.findDatabaseInfo(vconnid);

		if(databaseInfo==null){
			return VarsqlUtils.failResult(ResultStatusCode.ERROR, null, "connection info not found : "+ vconnid); 
		}else{
			resultObject = ResponseResult.list(MetaControlFactory.getDbInstanceFactory(databaseInfo.getType()).getServiceMenu());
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
		JobDetailDTO detailDto = jobEntityRepository.findJobDetailInfo(jobUid);
		
		if(detailDto == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job info not found : "+ jobUid);
		}
		
		return VarsqlUtils.getResponseResultItemOne(detailDto);
	}
	
	/**
	 * job 정보 저장. 
	 *
	 * @method : save
	 * @param dto
	 * @return
	 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult save(JobRequestDTO dto){
		
		logger.info("job info : {}", dto);

		// 저장 전에 검사한다(수정은 엔티티를 바꾸기 전에 — 실패 응답 뒤에 바뀐 값이 커밋되지 않게)
		ResponseResult invalid = schedulerMgmtServiceImpl.validateSave(dto, DDL_BACKUP_JOB_GROUP, true);
		if(invalid != null) {
			return invalid;
		}
		
		String jobUid =  dto.getJobUid();
		
		JobEntity entity;
		
		if(StringUtils.isBlank(jobUid)) {
			entity = dto.toEntity();
			
			jobUid = DaraclUtils.generateUUID();
			
			dto.setJobUid(jobUid);
			entity.setJobUid(jobUid);
		}else {
			entity = jobEntityRepository.findByJobUid(jobUid);
			if(entity == null) {
				
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job schedule info not found : "+ jobUid);
			}
			
			entity.setJobName(dto.getJobName());
			entity.setCronExpression(dto.getCronExpression());
			entity.setJobData(dto.getJobData());
			entity.setJobDescription(dto.getJobDescription());
		}
		
		entity.setJobGroup(DDL_BACKUP_JOB_GROUP);
		
		DBConnectionViewEntity dbConnectionEntity = dbConnectionViewEntityRepository.findByVconnid(dto.getVconnid());
		entity.setJobDBConnection(dbConnectionEntity);
		
		jobEntityRepository.save(entity);
		
		try {
			schedulerMgmtServiceImpl.saveOrUpdate(DDLBackupJob.class, JobVO.toVo(entity));
		} catch (SchedulerException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_SCHEDULER, e);
		}
		
		return ResponseResult.item(Integer.valueOf(1));
	}
}