package com.varsql.web.app.scheduler.service;

import org.quartz.Job;
import org.quartz.JobExecutionContext;

public interface JobService extends Job {
	public void execute(JobExecutionContext context);
}
