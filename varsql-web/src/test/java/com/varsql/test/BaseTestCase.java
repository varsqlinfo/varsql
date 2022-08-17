package com.varsql.test;

import com.varsql.core.configuration.Constants;
import com.varsql.web.configuration.scheduler.SchedulerCondition;
import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.base.AbstractRegAuditorModel;

public abstract class BaseTestCase {
	
	final protected String TEST_REG_ID = "0000001";
	
	static {
		System.setProperty(Constants.CONFIG_PROPERTY_KEY, "C:/zzz/resources/");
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
