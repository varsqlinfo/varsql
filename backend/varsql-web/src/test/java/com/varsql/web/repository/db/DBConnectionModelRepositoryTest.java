package com.varsql.web.repository.db;


import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.varsql.test.OnlyJpaTestCase;
import com.varsql.test.TestDataFactory;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.repository.spec.DBConnectionSpec;

class DBConnectionModelRepositoryTest extends OnlyJpaTestCase{

	@Autowired
    private DBConnectionEntityRepository dbConnectionModelRepository;

	@Autowired
	private DBTypeDriverProviderRepository driverProviderRepository;

	@Test
	void testSave() {
		
		DBConnectionEntity saveData = DBConnectionEntity.builder()
			.vname("testdb")
			.vserverip("123.123.123.1")
			.vport(12312)
			.vdatabasename("varsql")
			.vurl("jdbc:h2:file:E://varsql")
			.dbTypeDriverProvider(TestDataFactory.saveDriverProvider(driverProviderRepository))
			.vid("varsql")
			.vpw("")
			.urlDirectYn("Y")
			.vdbversion("1")
			.vdbschema("PUBLIC")
			.useYn("Y")
			.basetableYn("N")
			.schemaViewYn("N")
			.lazyloadYn("Y")
			.maxActive(50)
			.minIdle(10)
			.timeout(3000)
			.exportcount(3000)
			.maxSelectCount(10000).build();
		
		setRegUpdId(saveData);
		
		DBConnectionEntity saveEntity = dbConnectionModelRepository.save(saveData);
		
		DBConnectionEntity findData= dbConnectionModelRepository.findOne(DBConnectionSpec.detailInfo(saveEntity.getVconnid())).get();

		assertNotNull(findData.getVconnid());
		assertEquals(findData.getVname() , saveEntity.getVname());
		assertEquals(findData.getVurl() , saveEntity.getVurl());

	}
}