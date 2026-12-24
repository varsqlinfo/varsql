package com.varsql.web.app.manager.service;

import java.util.Map;

import org.quartz.SchedulerException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import com.varsql.web.scheduler.bean.JobBean;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.StringUtils;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.dto.scheduler.JobVO;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.model.mapper.scheduler.JobMapper;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.scheduler.job.BackupFileRemoveJob;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 시스템이 등록하는 일정(백업 파일 정리 등).
 * 만들거나 지울 수 없고 주기(cron)와 설명만 고친다. 관리자만 쓴다.
 */
@Service
@RequiredArgsConstructor
public class SystemJobServiceImpl {

	private final Logger logger = LoggerFactory.getLogger(SystemJobServiceImpl.class);

	/** 백업 파일 정리 */
	public static final String BACKUP_FILE_DELETE_JOB_UID = "varsql_backup_file_delete_job";
	public static final String BACKUP_FILE_DELETE_JOB_GROUP = "backupFileDeleteJobGroup";

	/** 시스템 일정의 종류(jobGroup)와 실행 클래스 */
	private static final Map<String, Class<? extends JobBean>> SYSTEM_JOBS = Map.of(BACKUP_FILE_DELETE_JOB_GROUP, BackupFileRemoveJob.class);

	private final JobEntityRepository jobEntityRepository;

	private final SchedulerMgmtServiceImpl schedulerMgmtServiceImpl;

	/** 시스템 일정인지(지우거나 다른 종류로 저장하지 못하게 막을 때 본다) */
	public static boolean isSystemJob(JobEntity entity) {
		return entity != null && entity.getJobGroup() != null && SYSTEM_JOBS.containsKey(entity.getJobGroup());
	}

	public ResponseResult findJobList(SearchParameter searchParameter) {
		if(!SecurityUtil.isAdmin()) {
			return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN, null, "admin only");
		}
		Page<JobEntity> result = jobEntityRepository.findByJobGroupInAndJobNameContaining(SYSTEM_JOBS.keySet(), searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter));
		return VarsqlUtils.getResponseResult(result, searchParameter, JobMapper.INSTANCE);
	}

	/** 주기와 설명 저장. 이름 · 종류 · 실행 내용은 바꾸지 않는다 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult save(JobRequestDTO dto) {
		if(!SecurityUtil.isAdmin()) {
			return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN, null, "admin only");
		}

		JobEntity entity = StringUtils.isBlank(dto.getJobUid()) ? null : jobEntityRepository.findByJobUid(dto.getJobUid());
		if(!isSystemJob(entity)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "system job not found : " + dto.getJobUid());
		}

		// cron 검사는 공통 검사를 쓴다(jobData 는 시스템 일정에 없으므로 빈 객체로 통과시킨다)
		dto.setJobData("{}");
		ResponseResult invalid = schedulerMgmtServiceImpl.validateSave(dto, entity.getJobGroup(), false);
		if(invalid != null) {
			return invalid;
		}

		logger.info("system job update : {}, cron : {} -> {}", entity.getJobUid(), entity.getCronExpression(), dto.getCronExpression());

		entity.setCronExpression(dto.getCronExpression());
		entity.setJobDescription(dto.getJobDescription());
		jobEntityRepository.save(entity);

		try {
			schedulerMgmtServiceImpl.saveOrUpdate(SYSTEM_JOBS.get(entity.getJobGroup()), JobVO.toVo(entity));
		} catch (SchedulerException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_SCHEDULER, e);
		}

		return ResponseResult.item(Integer.valueOf(1));
	}
}
