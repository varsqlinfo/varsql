package com.varsql.web.dto.scheduler;
import java.io.Serializable;

import com.varsql.web.model.entity.scheduler.JobScheduleEntity;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class JobScheduleVO implements Serializable{

	private static final long serialVersionUID = 1L;

	private String jobUid;
	
	private String uniqueJobName;

	private String jobName;
	
	private String jobGroup;
	
	private String vconnid; 

	private String jobDescription; 

	private String cronExpression;
	
	private String jobData;
	
	@Builder
	public JobScheduleVO(String jobUid, String uniqueJobName, String jobName, String jobGroup, String vconnid, String jobDescription, 
			String cronExpression, String jobData){
		this.jobUid = jobUid;
		this.uniqueJobName = uniqueJobName;
		this.jobName = jobName;
		this.jobGroup = jobGroup;
		this.vconnid = vconnid;
		this.jobDescription = jobDescription;
		this.cronExpression = cronExpression;
		this.jobData = jobData;
	}
	
	public static JobScheduleVO toVo(JobScheduleRequestDTO dto) {
		return JobScheduleVO.builder()
			.jobUid(dto.getJobUid())
			.uniqueJobName("name"+dto.getJobUid())
			.jobName(dto.getJobName())
			.jobGroup(dto.getJobGroup())
			.vconnid(dto.getVconnid())
			.cronExpression(dto.getCronExpression())
			.jobDescription(dto.getJobDescription())
			.jobData(dto.getJobData())
			.build();
	}
	
	public static JobScheduleVO toVo(JobScheduleEntity entity) {
		return JobScheduleVO.builder()
				.jobUid(entity.getJobUid())
				.uniqueJobName("name-"+entity.getJobUid())
				.jobName(entity.getJobName())
				.jobGroup(entity.getJobGroup())
				.vconnid(entity.getScheduleDBConnection().getVconnid())
				.cronExpression(entity.getCronExpression())
				.jobDescription(entity.getJobDescription())
				.jobData(entity.getJobData())
				.build();
	}

}