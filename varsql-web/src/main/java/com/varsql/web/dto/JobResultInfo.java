package com.varsql.web.dto;

import java.io.Serializable;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class JobResultInfo implements Serializable {
	private static final long serialVersionUID = 1L;
	
	private String startTime;

	private String endTime;
	
	private long totalCount;
	
	private long failCount; 
	
	private long runTime;
	
	private int loopCount;
	
	private String message;
	
	@Builder
	public JobResultInfo(String startTime, String endTime, long totalCount, long failCount, long runTime, int loopCount, String message) {
		this.startTime= startTime;
		this.endTime= endTime;
		this.totalCount = totalCount;
		this.failCount= failCount; 
		this.runTime= runTime;
		this.loopCount= loopCount;
		this.message= message;
	}
}
