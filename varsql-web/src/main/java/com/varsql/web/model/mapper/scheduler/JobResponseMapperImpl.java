package com.varsql.web.model.mapper.scheduler;

import org.springframework.stereotype.Component;

import com.varsql.web.dto.scheduler.JobResponseDTO;
import com.varsql.web.model.entity.scheduler.JobDetailsEntity;
import com.varsql.web.model.entity.scheduler.TriggersEntity;

@Component
public class JobResponseMapperImpl implements JobResponseMapper {

	@Override
	public JobResponseDTO toDto(TriggersEntity entity) {
		
		JobDetailsEntity jobDetail = entity.getJobDetailsEntity();
		
		return JobResponseDTO.builder()
			.schedName(entity.getSchedName())
			.triggerName(entity.getTriggerName())
			.triggerGroup(entity.getTriggerGroup())
			.jobName(entity.getJobName())
			.jobGroup(entity.getJobGroup())
			.description(entity.getDescription())
			.nextFireTime(entity.getNextFireTime())
			.prevFireTime(entity.getPrevFireTime())
			.priority(entity.getPriority())
			.triggerState(entity.getTriggerState())
			.triggerType(entity.getTriggerType())
			.startTime(entity.getStartTime())
			.endTime(entity.getEndTime())
			.calendarName(entity.getCalendarName())
			.misfireInstr(entity.getMisfireInstr())
			.jobDescription(jobDetail.getDescription())
			.jobClassName(jobDetail.getJobClassName())
			.isDurable(jobDetail.isDurable())
			.isNonconcurrent(jobDetail.isNonconcurrent())
			.isUpdateData(jobDetail.isUpdateData())
			.requestsRecovery(jobDetail.isRequestsRecovery())
		.build();
	}

	@Override
	public void updateFromDto(JobResponseDTO dto, TriggersEntity entity) {
		// TODO Auto-generated method stub
		
	}
}