package com.varsql.web.app.scheduler.service.impl;
import org.quartz.JobExecutionContext;
import org.springframework.stereotype.Component;

import com.varsql.web.app.scheduler.service.JobService;

@Component
public class DDLBackupJob implements JobService {
	

	@Override
	public void execute(JobExecutionContext context) {
		
		
		
		context.setResult("DDLBackupJob test");
	}
}