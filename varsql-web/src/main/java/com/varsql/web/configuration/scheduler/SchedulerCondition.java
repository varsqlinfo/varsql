package com.varsql.web.configuration.scheduler;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

import com.varsql.core.configuration.Configuration;

/**
 * 
 * 
 * @fileName : SchedulerCondition.java
 * @author : ytkim
 */
public class SchedulerCondition implements Condition {

	@Override
	public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
		return Configuration.getInstance().isScheduleEnable();
	}
}