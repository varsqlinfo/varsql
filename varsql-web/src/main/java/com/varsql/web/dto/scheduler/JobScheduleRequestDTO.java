package com.varsql.web.dto.scheduler;
import java.io.Serializable;

import javax.validation.constraints.NotEmpty;
import javax.validation.constraints.Size;

import com.varsql.web.model.entity.scheduler.JobScheduleEntity;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class JobScheduleRequestDTO implements Serializable{

	private static final long serialVersionUID = 1L;

	private String jobUid;
	
	@NotEmpty
	@Size(max=250)
	private String jobName;
	
	@NotEmpty
	private String vconnid; 

	@Size(max=250)
	private String jobDescription; 

	@Size(max=120)
	private String cronExpression;
	
	private String jobData;
	
	public JobScheduleEntity toEntity() {
		return JobScheduleEntity.builder()
			.jobUid(jobUid)
			.jobName(jobName)
			.vconnid(vconnid)
			.cronExpression(cronExpression)
			.jobDescription(jobDescription)
			.jobData(jobData)
			.build();
	}

}