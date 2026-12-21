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
		
		if(detailDto == null) {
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
		
		JOB_MODE jobMode = JOB_MODE.valueOf(mode);
		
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