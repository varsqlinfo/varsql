package com.varsql.web.configuration;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.core.type.AnnotatedTypeMetadata;

import com.varsql.core.configuration.Configuration;

public class InitCondition {

	public static class AppInitCondition implements Condition {

		@Override
		public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
			return Configuration.getInstance().isInit();
		}
	}
	
	public static class AppNotInitCondition implements Condition {
		
		@Override
		public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
			System.out.println("1111111111111111111111111111");
			System.out.println(System.getenv());
			return !Configuration.getInstance().isInit()||"test".equals(System.getProperty("spring.profiles.active"));
		}
	}
}