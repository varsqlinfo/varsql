package com.varsql.web.repository.db;


import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.varsql.test.OnlyJpaTestCase;
import com.varsql.test.TestDataFactory;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.DBGroupEntity;
import com.varsql.web.model.entity.db.DBTypeDriverProviderEntity;

class DBGroupMappingDbEntityRepositoryTest extends OnlyJpaTestCase {
	
	@Autowired
	DBGroupEntityRepository dbGroupEntityRepository;
	
	@Autowired
	DBGroupMappingDbEntityRepository dbGroupMappingDbEntityRepository;
	
	@Autowired
	DBConnectionEntityRepository dbConnectionEntityRepository;
	
	@Autowired
	DBGroupMappingUserEntityRepository dbGroupMappingUserEntityRepository;

	@Autowired
	DBTypeDriverProviderRepository driverProviderRepository; 
	
	@Test
	void test() {
		
		DBGroupEntity dbGroupEntity = DBGroupEntity.builder().groupName("test").groupDesc("").build();
		
		dbGroupEntity.setRegId("regId");
		dbGroupEntity.setUpdId("updId");
		
		dbGroupEntityRepository.save(dbGroupEntity);
		
		DBConnectionEntity conn = DBConnectionEntity.builder()
				.vname("test")
				.vdatabasename("dbname")
				.vdbschema("schema")
				.dbTypeDriverProvider(TestDataFactory.saveDriverProvider(driverProviderRepository))
				.build();
		
		conn.setRegId("regId");
		conn.setUpdId("updId");
		
		dbConnectionEntityRepository.save(conn);
		
		/*
		DBGroupMappingDbEntity dbGroupMappingDbEntity = DBGroupMappingDbEntity.builder()
			.groupDbEntity(dbGroupEntity)
			.connInfo(conn).build();
		
		dbGroupMappingDbEntity.setRegId("regId");
		
		dbGroupMappingDbEntityRepository.save(dbGroupMappingDbEntity);
		
		List<DBGroupMappingDbEntity> saveList = dbGroupMappingDbEntityRepository.findAll();
		
		saveList.forEach(item->{
			System.out.println("item.getConnInfo() : "+ item.getConnInfo());
		});
		
		
		
		assertTrue(saveList.size() > 0);
		
		*/
		
		
		
		
	}

}
