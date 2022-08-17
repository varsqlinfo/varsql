package com.varsql.web.app.scheduler.listener;

import org.quartz.JobExecutionContext;
import org.quartz.JobExecutionException;
import org.quartz.JobKey;
import org.quartz.JobListener;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.varsql.web.dto.JobResultVO;
import com.varsql.web.model.entity.scheduler.SchedulerHistoryEntity;
import com.varsql.web.repository.scheduler.SchedulerHistoryEntityRepository;
import com.varsql.web.util.ConvertUtils;

/**
 * 
* 
* @fileName	: JobsListener.java
* @author	: ytkim
 */
@Component
public class JobsListenerImpl implements JobListener {
	private final Logger logger = LoggerFactory.getLogger(JobsListenerImpl.class);
	
	@Autowired
	private SchedulerHistoryEntityRepository schedulerHistoryEntityRepository;
	
	@Override
	public String getName() {
		return "varsqlJobListener";
	}

	@Override
	public void jobWasExecuted(JobExecutionContext context, JobExecutionException jobException) {
		//JobDetail jobDetail = context.getJobDetail(); 
		JobKey jobKey = context.getJobDetail().getKey();
		
		logger.debug("jobWasExecuted at jobKey: {} ,jobName: {} ,FireTime: {} ,JobRunTime: {} ,instanceid: {}", jobKey, jobKey.getName(), context.getFireTime(), context.getJobRunTime(), context.getFireInstanceId());
		
		System.out.println(context.getResult());
		
		if(true) return ; 
		
		
		JobResultVO jobResultInfo = (JobResultVO)context.getResult();
		
		String message = (jobResultInfo.getMessage() == null ? "": jobResultInfo.getMessage()) +String.valueOf(context.get("message")); 
		
		message = message.length() > 1500 ? message.substring(0 , 1500) : message;
		
		SchedulerHistoryEntity schedulerHistoryEntity =SchedulerHistoryEntity.builder()
				.instanceId(context.getFireInstanceId())
				.jobGroup(jobKey.getGroup())
				.jobName(jobKey.getName())
				.startTime(ConvertUtils.longToTimestamp(context.getFireTime().getTime()))
				.endTime(ConvertUtils.longToTimestamp(System.currentTimeMillis()))
				.runTime(context.getJobRunTime())
				.message(message)
				.status(String.valueOf(context.get("status")))
				.build();
		
		if(jobResultInfo !=null) {
			schedulerHistoryEntity.setResultCount(jobResultInfo.getTotalCount());
			schedulerHistoryEntity.setFailCount(jobResultInfo.getFailCount());
		}
		
		schedulerHistoryEntityRepository.save(schedulerHistoryEntity);
		
	}

	@Override
	public void jobToBeExecuted(JobExecutionContext context) {
		// TODO Auto-generated method stub
		
	}

	@Override
	public void jobExecutionVetoed(JobExecutionContext context) {
		// TODO Auto-generated method stub
		
	}
}
