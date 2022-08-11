package com.varsql.web.dto.scheduler;
import java.io.Serializable;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Builder
public class JobResponseDTO implements Serializable{

	private static final long serialVersionUID = 1L;

	private String schedName; 

	private String triggerName; 

	private String triggerGroup; 

	private String jobName; 

	private String jobGroup; 

	private String description; 

	private long nextFireTime; 

	private long prevFireTime; 

	private int priority; 

	private String triggerState; 
	
	private String triggerType; 

	private long startTime; 

	private long endTime; 
	
	private String calendarName; 
	
	private int misfireInstr; 
	
	private String jobDescription; 

	private String jobClassName; 

	private boolean isDurable; 

	private boolean isNonconcurrent; 

	private boolean isUpdateData; 

	private boolean requestsRecovery; 
	

}