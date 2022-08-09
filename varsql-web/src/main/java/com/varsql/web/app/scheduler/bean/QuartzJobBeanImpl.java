package com.varsql.web.app.scheduler.bean;

import org.quartz.DisallowConcurrentExecution;
import org.quartz.JobExecutionContext;
import org.quartz.JobExecutionException;
import org.quartz.PersistJobDataAfterExecution;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.BatchStatus;
import org.springframework.batch.core.Job;
import org.springframework.batch.core.JobExecution;
import org.springframework.batch.core.JobParameters;
import org.springframework.batch.core.JobParametersBuilder;
import org.springframework.batch.core.configuration.JobLocator;
import org.springframework.batch.core.launch.JobLauncher;
import org.springframework.context.ApplicationContext;
import org.springframework.scheduling.quartz.QuartzJobBean;


/**
 * 
* 
* @fileName	: QuartzJobBeanImpl.java
* @author	: ytkim
 */
@PersistJobDataAfterExecution
@DisallowConcurrentExecution
public class QuartzJobBeanImpl extends QuartzJobBean {
 
	private final Logger logger = LoggerFactory.getLogger(QuartzJobBeanImpl.class);
	
    private String jobName;
    private JobLauncher jobLauncher;
    private JobLocator jobLocator;
    
    public String getJobName() {
        return jobName;
    }
 
    public void setJobName(String jobName) {
        this.jobName = jobName;
    }
 
    @Override
    protected void executeInternal(JobExecutionContext context) throws JobExecutionException {
    	
    	JobExecution jobExecution= null;
    	String message = "";
    	String status = BatchStatus.COMPLETED.name();
    	
        try {
        	
            ApplicationContext applicationContext = (ApplicationContext) context.getScheduler().getContext().get("applicationContext");
            jobLocator = (JobLocator) applicationContext.getBean(JobLocator.class);
            jobLauncher = (JobLauncher) applicationContext.getBean(JobLauncher.class);

            Job job = jobLocator.getJob(jobName);
            
            long idCurrentMillis = System.currentTimeMillis();
            JobParameters params = new JobParametersBuilder()
            		.addString("JobObjName", getJobName().concat(" and JobId= "+String.valueOf(idCurrentMillis)))
            		.toJobParameters();
            
            jobExecution = jobLauncher.run(job, params);
            
            if(jobExecution.getStatus()== BatchStatus.FAILED) {
            	boolean firstFlag = true; 
            	for (Throwable failExcep : jobExecution.getAllFailureExceptions()) {
            		if(firstFlag) {
            			StackTraceElement[] steArr = failExcep.getStackTrace(); 
            			message = failExcep.getMessage()+" -> " +( steArr.length > 0 ? steArr[0].toString() :"");
            		}
            		
            		logger.error("executeInternal : {} ", failExcep.getMessage(), failExcep);
            		firstFlag = false;
				}
            }
            
            status = jobExecution.getStatus().name();
        }catch (Exception e) {
        	status = BatchStatus.FAILED.name();
        	message = message +" executeInternal :  "+e.getMessage();
        	logger.error("executeInternal : {} ", message, e);
        }
        
        if(jobExecution != null) {
        	context.setResult(jobExecution.getExecutionContext().get("resultInfo"));
        }
        
        context.put("message", message);
        context.put("status", status);
    }
}