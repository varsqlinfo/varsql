package com.varsql.web.scheduler;

import org.quartz.SchedulerException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;

import com.varsql.core.configuration.Configuration;
import com.varsql.web.app.manager.service.SchedulerMgmtServiceImpl;
import com.varsql.web.app.manager.service.SystemJobServiceImpl;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.dto.scheduler.JobVO;
import com.varsql.web.model.entity.db.DBConnectionViewEntity;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.scheduler.job.BackupFileRemoveJob;

/**
 * 
*-----------------------------------------------------------------------------
* @fileName		: InitJobBean.java
* @desc		: 
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2023. 2. 5. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class InitJobBean {
	
	private final Logger logger = LoggerFactory.getLogger(InitJobBean.class);
	
	@Autowired
	private JobEntityRepository jobEntityRepository;
	
	@Autowired
	private SchedulerMgmtServiceImpl schedulerMgmtServiceImpl;

    public void init() {
        initBackupFileDeleteJob();
    }

	/**
	 * 백업 파일 정리 작업 등록.
	 * 서버가 뜰 때마다 지우고 다시 만들지 않는다(등록일 · 일시 정지 상태가 매번 초기화됐다).
	 * 없을 때만 새로 만든다. 설정 파일의 cron 은 처음 만들 때의 기본값이고,
	 * 그 뒤에는 화면(System Job)에서 고친 값을 따른다(서버가 뜰 때 설정값으로 되돌리지 않는다).
	 */
	private void initBackupFileDeleteJob() {
		final String jobUid = SystemJobServiceImpl.BACKUP_FILE_DELETE_JOB_UID;
		final String defaultCron = Configuration.getInstance().getBackupCleanupCron();

		JobEntity entity = jobEntityRepository.findByJobUid(jobUid);

		if(entity != null && org.quartz.CronExpression.isValidExpression(String.valueOf(entity.getCronExpression())) && schedulerMgmtServiceImpl.existsJob(JobVO.toVo(entity))) {
			logger.info("backup file delete job : already registered. cron : {}", entity.getCronExpression());
			return ;
		}

		boolean isNew = entity == null;

		if(isNew) {
			JobRequestDTO dto = new JobRequestDTO();
			dto.setJobUid(jobUid);
			dto.setCronExpression(defaultCron);
			dto.setJobName("backupFileDeleteJob");

			entity = dto.toEntity();
			entity.setJobUid(jobUid);
			entity.setRegId("vasqlAdmin");
		}

		entity.setJobName("backupFileDeleteJob");
		// 저장된 cron 이 쓸 수 없는 값일 때만 기본값으로 바꾼다
		final String cronExpression = isNew || !org.quartz.CronExpression.isValidExpression(String.valueOf(entity.getCronExpression())) ? defaultCron : entity.getCronExpression();
		entity.setCronExpression(cronExpression);
		entity.setJobGroup(SystemJobServiceImpl.BACKUP_FILE_DELETE_JOB_GROUP);
		entity.setJobDBConnection(DBConnectionViewEntity.builder().vconnid("empty").build());
		entity.setUpdId("vasqlAdmin");

		jobEntityRepository.save(entity);

		logger.info("backup file delete job : {}. cron : {}", isNew ? "register" : "update", cronExpression);

		try {
			// 스케줄러에 있으면 cron 만 바꾸고(일시 정지 상태 유지), 없으면 새로 올린다
			schedulerMgmtServiceImpl.saveOrUpdate(BackupFileRemoveJob.class, JobVO.toVo(entity));
		} catch (SchedulerException e) {
			logger.error("backup file delete job error : {}", e.getMessage(), e);
		}
	}
}
