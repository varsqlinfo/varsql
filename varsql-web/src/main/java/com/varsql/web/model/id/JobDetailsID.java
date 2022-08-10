package com.varsql.web.model.id;

import java.io.Serializable;

import javax.persistence.Column;

import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Setter
@Getter
@NoArgsConstructor
@EqualsAndHashCode(of= {"schedName","jobName","jobGroup"})
public class JobDetailsID implements Serializable {

	private static final long serialVersionUID = 1L;

	@Column(name ="SCHED_NAME")
	private String schedName; 

	@Column(name ="JOB_NAME")
	private String jobName; 

	@Column(name ="JOB_GROUP")
	private String jobGroup; 

}
