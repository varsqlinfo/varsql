package com.varsql.test;

import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.autoconfigure.OverrideAutoConfiguration;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase.Replace;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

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
public abstract class OnlyJpaTestCase extends BaseTestCase{
	
}

