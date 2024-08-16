package com.varsql.web.dto.task;
import javax.validation.constraints.NotEmpty;

import com.varsql.web.model.entity.task.TaskTransperEntity;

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
public class TaskTransperRequestDTO extends TaskRequestDTO{
	@NotEmpty
	private String transperType; 

	private int commitCount; 
	
	@NotEmpty
	private String sourceVconnid;
	
	private String sourceConfig; 

	@NotEmpty
	private String targetVconnid;
	
	private String targetConfig; 
	
	public TaskTransperEntity toEntity() {
		return TaskTransperEntity.builder()
			.taskName(getTaskName())
			.taskId(getTaskId())
			.useYn(!"N".equals(getUseYn()))
			.description(getDescription())
			
			.transperType(transperType)
			.commitCount(commitCount)
			.sourceVconnid(sourceVconnid)
			.sourceConfig(sourceConfig)
			.targetVconnid(targetVconnid)
			.targetConfig(targetConfig)
			.build();
	}
}