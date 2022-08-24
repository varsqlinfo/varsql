package com.varsql.web.app.scheduler;

import org.quartz.CronScheduleBuilder;
import org.quartz.CronTrigger;
import org.quartz.Job;
import org.quartz.JobBuilder;
import org.quartz.JobDetail;
import org.quartz.JobKey;
import org.quartz.Scheduler;
import org.quartz.SchedulerException;
import org.quartz.TriggerBuilder;
import org.quartz.TriggerKey;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.dto.scheduler.JobScheduleVO;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.utils.VartechUtils;

public class JOBServiceUtils {
	
	final public static String JOB_UID = "jobUid"; 
	
	public static void addJob(Scheduler scheduler, Class<? extends Job> jobServiceClass, JobScheduleVO vo) throws SchedulerException{
		
		if(StringUtils.isBlank(vo.getCronExpression())) {
			throw new VarsqlRuntimeException(VarsqlAppCode.ERROR ,"cron");
		}
		
		String jobName = vo.getJobUid();
		String jobGroup = vo.getJobGroup();
		
		JobDetail jobDetail = JobBuilder.newJob(jobServiceClass).withIdentity(jobName, jobGroup)
                .build();
		
		CronTrigger cronTrigger  = TriggerBuilder.newTrigger().withIdentity(jobName, jobGroup)
                .withSchedule(CronScheduleBuilder.cronSchedule(vo.getCronExpression()))
                .withDescription(StringUtils.isBlank(vo.getJobDescription())? vo.getJobName() : vo.getJobDescription())
                .build();
        
		cronTrigger.getJobDataMap().put("jobScheduleVO", VartechUtils.objectToJsonString(vo));
        
		scheduler.scheduleJob(jobDetail, cronTrigger);
	}
	
	/**
	 * job 정보 업데이트. 
	 *
	 * @method : updateJobCronSchedule
	 * @param scheduler
	 * @param vo
	 * @throws Exception
	 */
	public static void updateJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException{
        if(StringUtils.isBlank(vo.getCronExpression())) {
			throw new VarsqlRuntimeException(VarsqlAppCode.ERROR ,"cron");
		}
        
        TriggerKey triggerKey = TriggerKey.triggerKey(vo.getJobUid(), vo.getJobGroup());
        
        CronTrigger cronTrigger = (CronTrigger) scheduler.getTrigger(triggerKey);
        CronScheduleBuilder cronScheduleBuilder = CronScheduleBuilder.cronSchedule(vo.getCronExpression());
        cronTrigger = cronTrigger.getTriggerBuilder().withIdentity(triggerKey).withSchedule(cronScheduleBuilder)
        		.withDescription(StringUtils.isBlank(vo.getJobDescription())? vo.getJobName() : vo.getJobDescription()).build();
        
        
        cronTrigger.getJobDataMap().put("jobScheduleVO", VartechUtils.objectToJsonString(vo));
        
        scheduler.rescheduleJob(triggerKey, cronTrigger);
    }
	
	/**
	 * job 삭제.
	 *
	 * @method : deleteJob
	 * @param scheduler
	 * @param vo
	 * @throws SchedulerException
	 */
	public static void deleteJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException{
        JobKey jobKey = JobKey.jobKey(vo.getJobUid(), vo.getJobGroup());
        scheduler.deleteJob(jobKey);
    }
	
	/**
	 * job 실행
	 *
	 * @method : runJob
	 * @param scheduler
	 * @param vo
	 * @throws SchedulerException
	 */
	public static void runJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException{
		
        JobKey jobKey = JobKey.jobKey(vo.getJobUid(), vo.getJobGroup());
        scheduler.triggerJob(jobKey);
    }
	
	
	/**
	 * 일시정지
	 *
	 * @method : pauseJob
	 * @param scheduler
	 * @param vo
	 * @throws SchedulerException
	 */
	public static void pauseJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException {
		JobKey jobKey = JobKey.jobKey(vo.getJobUid(), vo.getJobGroup());
		scheduler.pauseJob(jobKey);
	}
	
	/**
	 * job 재시작
	 *
	 * @method : resumeJob
	 * @param scheduler
	 * @param vo
	 * @throws SchedulerException
	 */
	public static void resumeJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException{
        JobKey jobKey = JobKey.jobKey(vo.getJobUid(), vo.getJobGroup());
        scheduler.resumeJob(jobKey);
    }
}
