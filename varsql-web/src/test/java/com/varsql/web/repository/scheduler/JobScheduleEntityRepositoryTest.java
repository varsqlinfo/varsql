package com.varsql.web.repository.scheduler;

import static org.junit.Assert.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;

import com.varsql.test.BaseJpaTestCase;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.scheduler.JobScheduleEntity;
import com.varsql.web.model.mapper.scheduler.JobScheduleMapper;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.SearchParameter;
import com.vartech.common.utils.VartechUtils;

class JobScheduleEntityRepositoryTest extends BaseJpaTestCase{
	
	@Autowired
	private JobScheduleEntityRepository jobScheduleEntityRepository; 
	
	@Test
	void test() {
		
		String uid = VartechUtils.generateUUID();
		
		JobScheduleEntity entity = JobScheduleEntity.builder()
			.scheduleDBConnection(DBConnectionEntity.builder().vconnid("000001").build())
			.cronExpression("0 0 3 * * ?")
			.jobName("test")
			.jobUid(uid)
			.build();
		
		entity.setRegId(TEST_REG_ID);
		entity.setUpdId(TEST_REG_ID);
		
		final JobScheduleEntity saveEntity = jobScheduleEntityRepository.save(entity);
		
		assertEquals(uid, saveEntity.getJobUid());
	}
	
	
	@Test
	void searchTest() {
		SearchParameter searchParameter = new SearchParameter.Builder("",1, 10).build();
		
		
//		Page<JobScheduleEntity> result = jobScheduleEntityRepository.findByJobNameContaining(searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter));
//		
//		assertTrue("searchTest",result.getSize() > 0);
		
	}
	

}
