package com.varsql.test;

import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.autoconfigure.OverrideAutoConfiguration;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase.Replace;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.test.configuration.JPATestConfigurer;

@ActiveProfiles("test")
@SpringBootTest(properties = "classpath:application-test.properties", classes= {
	JPATestConfigurer.class
})
@OverrideAutoConfiguration(enabled = false) 
@ImportAutoConfiguration(value = {
//		CacheAutoConfiguration.class,
//        JpaRepositoriesAutoConfiguration.class,
//        DataSourceAutoConfiguration.class,
//        DataSourceTransactionManagerAutoConfiguration.class,
//        HibernateJpaAutoConfiguration.class,
//        TransactionAutoConfiguration.class,
//        TestDatabaseAutoConfiguration.class,
//        TestEntityManagerAutoConfiguration.class
})
@AutoConfigureTestDatabase(replace = Replace.NONE)
// 각 테스트는 트랜잭션 안에서 실행되고 끝나면 롤백된다(테스트끼리 데이터가 섞이지 않게 한다).
@Transactional
public abstract class OnlyJpaTestCase extends BaseTestCase{
	
}

