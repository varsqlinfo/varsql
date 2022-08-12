package com.varsql.web.model.entity.scheduler;
import javax.persistence.Column;
import javax.persistence.Entity;
import javax.persistence.FetchType;
import javax.persistence.Id;
import javax.persistence.JoinColumn;
import javax.persistence.OneToOne;
import javax.persistence.Table;

import org.hibernate.annotations.DynamicUpdate;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.user.RegInfoEntity;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = JobScheduleEntity._TB_NAME)
public class JobScheduleEntity extends AbstractAuditorModel{

	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME="VTQTZ_JOB_SCHEDULE";
	
	@Id
	@Column(name ="JOB_UID")
	private String jobUid;
	
	@Column(name ="JOB_NAME")
	private String jobName; 

	@Column(name ="VCONNID")
	private String vconnid; 

	@Column(name ="JOB_DATA")
	private String jobData; 

	@Column(name ="CRON_EXPRESSION")
	private String cronExpression;
	
	@Column(name ="JOB_DESCRIPTION")
	private String jobDescription; 
	
	@JsonIgnore
	@OneToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = VCONNID ,referencedColumnName = DBConnectionEntity.VCONNID, nullable = false, insertable =false , updatable =false)
	private DBConnectionEntity dbConnectionEntity; 

	@Builder
	public JobScheduleEntity (String jobUid, String jobName, String vconnid, String jobData, String cronExpression, String jobDescription) {
		this.jobUid = jobUid;
		this.jobName = jobName;
		this.vconnid = vconnid;
		this.jobData = jobData;
		this.cronExpression = cronExpression;
		this.jobDescription = jobDescription;
	}

	public final static String JOB_UID="jobUid";
	public final static String JOB_NAME="jobName";
	public final static String VCONNID="vconnid";
	public final static String JOB_DATA="jobData";
	public final static String CRON_EXPRESSION="cronExpression";
	public final static String JOB_DESCRIPTION="jobDescription";
	
}