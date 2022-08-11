package com.varsql.web.model.entity.scheduler;
import java.util.List;

import javax.persistence.Column;
import javax.persistence.Entity;
import javax.persistence.FetchType;
import javax.persistence.Id;
import javax.persistence.IdClass;
import javax.persistence.OneToMany;
import javax.persistence.Table;

import org.hibernate.annotations.DynamicUpdate;

import com.varsql.web.model.id.JobDetailsID;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@IdClass(JobDetailsID.class)
@Table(name = JobDetailsEntity._TB_NAME)
public class JobDetailsEntity{

	public final static String _TB_NAME="VTQTZ_JOB_DETAILS";
	
	@Id
	private String schedName; 

	@Id
	private String jobName; 

	@Id
	private String jobGroup; 

	@Column(name ="DESCRIPTION")
	private String description; 

	@Column(name ="JOB_CLASS_NAME")
	private String jobClassName; 

	@Column(name ="IS_DURABLE")
	private boolean isDurable; 

	@Column(name ="IS_NONCONCURRENT")
	private boolean isNonconcurrent; 

	@Column(name ="IS_UPDATE_DATA")
	private boolean isUpdateData; 

	@Column(name ="REQUESTS_RECOVERY")
	private boolean requestsRecovery; 
	
	@OneToMany(fetch = FetchType.EAGER)
	private List<TriggersEntity> triggerList;
	
//	@Column(name ="JOB_DATA")
//	private Object jobData;

	@Builder
	public JobDetailsEntity (String schedName, String jobName, String jobGroup, String description, String jobClassName, boolean isDurable, boolean isNonconcurrent, boolean isUpdateData, boolean requestsRecovery, Object jobData) {
	this.schedName = schedName;
		this.jobName = jobName;
		this.jobGroup = jobGroup;
		this.description = description;
		this.jobClassName = jobClassName;
		this.isDurable = isDurable;
		this.isNonconcurrent = isNonconcurrent;
		this.isUpdateData = isUpdateData;
		this.requestsRecovery = requestsRecovery;
		//this.jobData = jobData;
	}

	public final static String SCHED_NAME="schedName";
	public final static String JOB_NAME="jobName";
	public final static String JOB_GROUP="jobGroup";
	public final static String DESCRIPTION="description";
	public final static String JOB_CLASS_NAME="jobClassName";
	public final static String IS_DURABLE="isDurable";
	public final static String IS_NONCONCURRENT="isNonconcurrent";
	public final static String IS_UPDATE_DATA="isUpdateData";
	public final static String REQUESTS_RECOVERY="requestsRecovery";
	public final static String JOB_DATA="jobData";
}