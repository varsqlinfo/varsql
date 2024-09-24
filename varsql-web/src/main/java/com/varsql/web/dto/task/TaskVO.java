package com.varsql.web.dto.task;
import java.io.Serializable;

import com.varsql.web.model.entity.scheduler.JobEntity;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

@Getter
@Setter
@ToString
@NoArgsConstructor
public class TaskVO implements Serializable{

	private static final long serialVersionUID = 1L;

	private String jobUid;
	
	private String jobName;
	
	private String jobGroup;
	
	private String jobDescription; 

	private String cronExpression;
	
	private String jobData;
	
	@Builder
	public TaskVO(String jobUid, String jobName, String jobGroup, String jobDescription, 
			String cronExpression, String jobData){
		this.jobUid = jobUid;
		this.jobName = jobName;
		this.jobGroup = jobGroup;
		this.jobDescription = jobDescription;
		this.cronExpression = cronExpression;
		this.jobData = jobData;
	}
	
	public static TaskVO toVo(JobEntity entity) {
		return TaskVO.builder()
				.jobUid(entity.getJobUid())
				.jobName(entity.getJobName())
				.jobGroup(entity.getJobGroup())
				.cronExpression(entity.getCronExpression())
				.jobDescription(entity.getJobDescription())
				.jobData(entity.getJobData())
				.build();
	}

}