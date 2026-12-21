package com.varsql.test;

import com.varsql.core.configuration.Constants;
import com.varsql.web.configuration.scheduler.SchedulerCondition;
import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.base.AbstractRegAuditorModel;

public abstract class BaseTestCase {
	
	final protected String TEST_REG_ID = "0000001";
	
	static {
		// Gradle 테스트는 build/test-varsql-home 을 넘겨준다(사용자 설치 경로 보호). IDE 단독 실행 시에만 기존 개발 경로를 쓴다.
		if(System.getProperty(Constants.CONFIG_PROPERTY_KEY) == null) {
			System.setProperty(Constants.CONFIG_PROPERTY_KEY, "C:\\zzz\\aavarsql");
		}
		System.setProperty(SchedulerCondition.SYSTEM_PROP_CONFIG_KEY, "Y");	// quartz 실행 안하기 위해서 셋팅
	}
	
	
	public AbstractAuditorModel setRegUpdId(AbstractAuditorModel model) {
		model.setRegId(TEST_REG_ID);
		model.setUpdId(TEST_REG_ID);
		
		return model; 
	}
	
	public AbstractRegAuditorModel setRegId(AbstractRegAuditorModel model) {
		model.setRegId(TEST_REG_ID);
		
		return model; 
	}
}
