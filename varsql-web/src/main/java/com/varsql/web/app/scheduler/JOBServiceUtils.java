package com.varsql.web.app.scheduler;

import org.quartz.CronScheduleBuilder;
import org.quartz.CronTrigger;
import org.quartz.JobBuilder;
import org.quartz.JobDetail;
import org.quartz.JobKey;
import org.quartz.Scheduler;
import org.quartz.SchedulerException;
import org.quartz.TriggerBuilder;
import org.quartz.TriggerKey;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.app.scheduler.service.JobService;
import com.varsql.web.dto.scheduler.JobScheduleVO;
import com.vartech.common.utils.StringUtils;

public class JOBServiceUtils {
	
	final public static String JOB_UID = "jobUid"; 
	
	public static void addJob(Scheduler scheduler, JobScheduleVO vo) throws SchedulerException{
		
		if(StringUtils.isBlank(vo.getCronExpression())) {
			throw new VarsqlRuntimeException(VarsqlAppCode.ERROR ,"cron");
		}
		
		String jobName = vo.getUniqueJobName();
		String jobGroup = vo.getJobGroup();
		
		JobDetail jobDetail = JobBuilder.newJob(JobService.class).withIdentity(jobName, jobGroup)
                .build();
		
        jobDetail.getJobDataMap().put(JOB_UID, vo.getJobUid());
        
        CronTrigger cronTrigger = TriggerBuilder.newTrigger().withIdentity(jobName, jobGroup)
                .withSchedule(CronScheduleBuilder.cronSchedule(vo.getCronExpression()))
                .withDescription(StringUtils.isBlank(vo.getJobDescription())? vo.getJobName() : vo.getJobDescription())
                .build();
        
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
        
        TriggerKey triggerKey = TriggerKey.triggerKey(vo.getUniqueJobName(), vo.getJobGroup());
        
        CronTrigger cronTrigger = (CronTrigger) scheduler.getTrigger(triggerKey);
        CronScheduleBuilder cronScheduleBuilder = CronScheduleBuilder.cronSchedule(vo.getCronExpression());
        cronTrigger = cronTrigger.getTriggerBuilder().withIdentity(triggerKey).withSchedule(cronScheduleBuilder)
        		.withDescription(StringUtils.isBlank(vo.getJobDescription())? vo.getJobName() : vo.getJobDescription()).build();
        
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
        JobKey jobKey = JobKey.jobKey(vo.getUniqueJobName(), vo.getJobGroup());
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
		
        JobKey jobKey = JobKey.jobKey(vo.getUniqueJobName(), vo.getJobGroup());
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
		JobKey jobKey = JobKey.jobKey(vo.getUniqueJobName(), vo.getJobGroup());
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
        JobKey jobKey = JobKey.jobKey(vo.getUniqueJobName(), vo.getJobGroup());
        scheduler.resumeJob(jobKey);
    }
}
