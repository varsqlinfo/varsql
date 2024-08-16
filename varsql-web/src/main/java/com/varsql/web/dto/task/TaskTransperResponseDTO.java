package com.varsql.web.dto.task;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * task 
 * @author ytkim
 *
 */
@Getter
@Setter
@NoArgsConstructor
public class TaskTransperResponseDTO extends TaskResponseDTO{
	
	private String transperType; 

	private int commitCount; 
	
	private String sourceVconnid; 
	private String sourceVname; 
	private String sourceConfig; 

	private String targetVconnid; 
	private String targetVname; 
	private String targetConfig; 
}