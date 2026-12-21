package com.varsql.web.repository.scheduler;

import com.varsql.web.util.VarsqlUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.varsql.test.OnlyJpaTestCase;
import com.varsql.test.TestDataFactory;
import com.varsql.web.model.entity.db.DBConnectionViewEntity;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.db.DBTypeDriverProviderRepository;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.utils.DaraclUtils;

class JobEntityRepositoryTest extends OnlyJpaTestCase{
	
	@Autowired
	private JobEntityRepository jobScheduleEntityRepository; 

	@Autowired
	private DBConnectionEntityRepository connectionRepository;

	@Autowired
	private DBTypeDriverProviderRepository driverProviderRepository;
	
	@Test
	void test() {
		
		String uid = DaraclUtils.generateUUID();
		
		JobEntity entity = JobEntity.builder()
			.jobDBConnection(DBConnectionViewEntity.builder().vconnid(TestDataFactory.saveConnection(connectionRepository, driverProviderRepository).getVconnid()).build())
			.jobGroup("test-group")
			.cronExpression("0 0 3 * * ?")
			.jobName("test")
			.jobUid(uid)
			.build();
		
		entity.setRegId(TEST_REG_ID);
		entity.setUpdId(TEST_REG_ID);
		
		final JobEntity saveEntity = jobScheduleEntityRepository.save(entity);
		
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
