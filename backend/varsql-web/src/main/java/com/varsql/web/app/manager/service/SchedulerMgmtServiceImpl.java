package com.varsql.web.app.manager.service;
import org.quartz.Scheduler;
import org.quartz.SchedulerException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.ExecuteType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.execution.ExecutionHistoryResponseDTO;
import com.varsql.web.dto.scheduler.JobDetailDTO;
import com.varsql.web.dto.scheduler.JobVO;
import com.varsql.web.model.entity.execution.ExecutionHistoryEntity;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.execution.ExecutionHistoryEntityRepository;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.scheduler.JOBServiceUtils;
import com.varsql.web.scheduler.bean.JobBean;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;

import lombok.RequiredArgsConstructor;

/**
 * scheduler management service
* 
* @fileName	: SchedulerMgmtServiceImpl.java
* @author	: ytkim
 */
@Service
@RequiredArgsConstructor
public class SchedulerMgmtServiceImpl extends AbstractService{
	
	private final Logger logger = LoggerFactory.getLogger(SchedulerMgmtServiceImpl.class);
	
	enum JOB_MODE{
		RUN, PAUSE, RESUME
	}
	
	private final DBConnectionEntityRepository  dbConnectionEntityRepository;

	private final JobEntityRepository jobEntityRepository;
	
	private final ExecutionHistoryEntityRepository executionHistoryEntityRepository;  
	
	// @Qualifier(APP_SCHEDULER) 를 두지 않는다. lombok.config(copyableAnnotations Qualifier) 적용 후 생성자에 복사되면
	// 스케줄 비활성(QuartzConfig 미생성) 시 기동이 실패한다. 기존처럼 타입으로 주입: 활성이면 varsqlScheduler,
	// 비활성이면 Boot QuartzAutoConfiguration 의 기본 Scheduler(SchedulerFactoryBean 이 없을 때만 생성).
	private final Scheduler scheduler;

	private final com.varsql.web.repository.db.DBConnectionViewEntityRepository dbConnectionViewEntityRepository;
	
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
			DatabaseParamInfo dpi = new DatabaseParamInfo(databaseInfo);
			dpi.setObjectType(DBObjectType.TABLE.getObjectTypeId());

			MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(dpi.getDbType());
			resultObject = ResponseResult.list(dbMetaEnum.getDBObjectList(DBObjectType.TABLE.getObjectTypeId(), dpi));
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
		
		// trigger 가 없는 Job 은 빈 상세가 온다(기존 동작). Job 자체가 없을 때만 NOT_FOUND
		if(detailDto == null || (detailDto.getJobUid() == null && jobEntityRepository.findByJobUid(jobUid) == null)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job info not found : "+ jobUid);
		}
		
		return VarsqlUtils.getResponseResultItemOne(detailDto);
	}
	
	/**
	 * job 정보 저장. 
	 *
	 * @method : saveOrUpdate
	 * @param class1
	 * @param jobVO
	 * @throws SchedulerException
	 */
	/**
	 * 스케줄 저장 전 검사. 문제가 있으면 실패 응답, 없으면 null.
	 * cron 식(형식, 앞으로 실행될 시각이 있는지), jobData(JSON 객체), 수정 대상의 종류(jobGroup), DB 를 본다.
	 */
	public ResponseResult validateSave(com.varsql.web.dto.scheduler.JobRequestDTO dto, String jobGroup, boolean checkDb) {
		String cron = dto.getCronExpression() == null ? "" : dto.getCronExpression().trim();
		if(cron.isEmpty() || !org.quartz.CronExpression.isValidExpression(cron)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid cron expression : " + cron, com.daracl.common.app.beans.api.ItemResponse.of("cronExpression"));
		}
		try {
			if(new org.quartz.CronExpression(cron).getNextValidTimeAfter(new java.util.Date()) == null) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "cron expression will never fire : " + cron, com.daracl.common.app.beans.api.ItemResponse.of("cronExpression"));
			}
		}catch(java.text.ParseException e) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid cron expression : " + cron, com.daracl.common.app.beans.api.ItemResponse.of("cronExpression"));
		}
		dto.setCronExpression(cron);

		// jobData 는 실행 때 JSON 으로 읽는다. 깨진 값은 저장하지 않는다
		boolean validData = false;
		try {
			validData = dto.getJobData() != null && !dto.getJobData().isBlank() && new com.fasterxml.jackson.databind.ObjectMapper().readTree(dto.getJobData()).isObject();
		}catch(Exception e) {
			validData = false;
		}
		if(!validData) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "jobData is not valid json", com.daracl.common.app.beans.api.ItemResponse.of("jobData"));
		}

		// 다른 종류의 스케줄을 수정하면 jobGroup 이 바뀌어 스케줄러에 같은 Job 이 두 번 등록된다
		if(dto.getJobUid() != null && !dto.getJobUid().isBlank()) {
			JobEntity saved = jobEntityRepository.findByJobUid(dto.getJobUid());
			if(saved != null && saved.getJobGroup() != null && !saved.getJobGroup().equals(jobGroup)) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "job type mismatch : " + saved.getJobGroup(), com.daracl.common.app.beans.api.ItemResponse.of("jobUid"));
			}
		}

		if(checkDb && dbConnectionViewEntityRepository.findByVconnid(dto.getVconnid()) == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "connection info not found : " + dto.getVconnid());
		}
		return null;
	}

	/** 스케줄러(Quartz)에 작업이 올라가 있는지 */
	public boolean existsJob(JobVO jobVO) {
		try {
			return scheduler.checkExists(org.quartz.JobKey.jobKey(jobVO.getJobUid(), jobVO.getJobGroup()));
		} catch (SchedulerException e) {
			logger.warn("job exists check error : {}", e.getMessage());
			return false;
		}
	}

	public void saveOrUpdate(Class<? extends JobBean> clazz, JobVO jobVO) throws SchedulerException {
		JOBServiceUtils.saveOrUpdate(scheduler, clazz, jobVO);
	}
	
	/**
	 * job 정보 삭제.
	 *
	 * @method : delete
	 * @param jobUid
	 * @return
	 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult delete(String jobUid) {
		logger.info("delete job uid : {}", jobUid);
		JobEntity entity = jobEntityRepository.findByJobUid(jobUid);
		
		if(entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job info not found : "+ jobUid);
		}

		// 시스템이 등록한 일정은 지우지 않는다(지워도 서버가 뜰 때 다시 등록된다)
		if(SystemJobServiceImpl.isSystemJob(entity)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "system job can not be deleted : "+ jobUid);
		}
		
		jobEntityRepository.delete(entity);
		
		try {
			JOBServiceUtils.deleteJob(scheduler, JobVO.toVo(entity));
		} catch (SchedulerException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_SCHEDULER, e);
		}
		
		return VarsqlUtils.getResponseResultItemOne(Integer.valueOf(1));
	}
	
	/**
	 * job control 
	 *
	 * @method : jobCtrl
	 * @param jobUid
	 * @param mode  run, pause, resume
	 * @return
	 */
	public ResponseResult jobCtrl(String jobUid, String mode) { 
		JobEntity entity = jobEntityRepository.findByJobUid(jobUid);
		
		if(entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job info not found : "+ jobUid);
		}
		
		JOB_MODE jobMode;
		try {
			jobMode = JOB_MODE.valueOf(mode);
		}catch(IllegalArgumentException e) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid mode : " + mode, com.daracl.common.app.beans.api.ItemResponse.of("mode"));
		}

		// 스케줄러에 등록되지 않은 Job(스케줄 저장소가 비워진 경우 등)은 NPE 대신 알려 준다
		try {
			if(JOB_MODE.RUN.equals(jobMode) && !scheduler.checkExists(org.quartz.JobKey.jobKey(entity.getJobUid(), entity.getJobGroup()))) {
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "job is not registered in scheduler. save the schedule again : " + jobUid);
			}
		}catch(SchedulerException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_SCHEDULER, e);
		}
		
		try {
			if(JOB_MODE.RUN.equals(jobMode)) { // 실행
				JOBServiceUtils.runJob(scheduler, JobVO.toVo(entity));
			}else if(JOB_MODE.PAUSE.equals(jobMode)) { // 멈춤 
				JOBServiceUtils.pauseJob(scheduler, JobVO.toVo(entity));
			}else if(JOB_MODE.RESUME.equals(jobMode)) { // 재시작
				JOBServiceUtils.resumeJob(scheduler, JobVO.toVo(entity));
			}
			return findDetailInfo(jobUid);
		} catch (SchedulerException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_SCHEDULER, e);
		}
	}

	/**
	 * schedule history
	 *
	 * @method : findHistory
	 * @param jobUid
	 * @param schParam
	 * @return
	 */
	public ResponseResult findHistory(String jobUid, SearchParameter schParam) {
		
		Page<ExecutionHistoryResponseDTO> result = executionHistoryEntityRepository.findByTargetId(jobUid, ExecuteType.BATCH, VarsqlUtils.convertSearchInfoToPage(schParam, Sort.by(ExecutionHistoryEntity.START_TIME).descending()));
		
		return VarsqlUtils.getResponseResult(result.getContent(), result.getTotalElements(), schParam);
	}
}