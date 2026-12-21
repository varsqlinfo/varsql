package com.varsql.test;

import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.DBTypeDriverProviderEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.db.DBTypeDriverProviderRepository;

/**
 * 리포지토리 테스트용 선행 데이터 생성.
 * 테스트 DB 는 매번 새로 만들어지므로(기본 데이터만 존재) 테스트가 필요한 부모 행을 직접 만든다.
 */
public final class TestDataFactory {

	public static final String TEST_USER_ID = "0000001";

	private TestDataFactory() {}

	public static DBTypeDriverProviderEntity saveDriverProvider(DBTypeDriverProviderRepository repository) {
		DBTypeDriverProviderEntity provider = DBTypeDriverProviderEntity.builder()
			.driverId("004")
			.providerName("test-h2")
			.dbType("H2")
			.directYn("N")
			.driverClass("org.h2.Driver")
			.pathType("N")
			.validationQuery("select 1")
			.build();
		provider.setRegId(TEST_USER_ID);
		provider.setUpdId(TEST_USER_ID);
		return repository.save(provider);
	}

	public static DBConnectionEntity.DBConnectionEntityBuilder connectionBuilder(DBTypeDriverProviderEntity provider) {
		return DBConnectionEntity.builder()
			.vname("testdb")
			.vserverip("127.0.0.1")
			.vport(9092)
			.vdatabasename("varsql")
			.vurl("jdbc:h2:mem:varsql-test")
			.dbTypeDriverProvider(provider)
			.vid("sa")
			.vpw("")
			.urlDirectYn("Y")
			.vdbversion("1")
			.vdbschema("PUBLIC")
			.useYn("Y")
			.basetableYn("N")
			.schemaViewYn("N")
			.lazyloadYn("Y")
			.maxActive(10)
			.minIdle(1)
			.timeout(3000)
			.exportcount(3000)
			.maxSelectCount(10000);
	}

	public static DBConnectionEntity saveConnection(DBConnectionEntityRepository connRepository, DBTypeDriverProviderRepository providerRepository) {
		DBConnectionEntity conn = connectionBuilder(saveDriverProvider(providerRepository)).build();
		conn.setRegId(TEST_USER_ID);
		conn.setUpdId(TEST_USER_ID);
		return connRepository.save(conn);
	}
}
