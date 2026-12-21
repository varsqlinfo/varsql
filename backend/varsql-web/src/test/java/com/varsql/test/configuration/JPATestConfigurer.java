package com.varsql.test.configuration;
import java.io.IOException;
import java.util.Properties;
import java.util.concurrent.Callable;
import java.util.concurrent.Future;

import javax.sql.DataSource;

import org.apache.commons.dbcp2.BasicDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.config.PropertiesFactoryBean;
import jakarta.persistence.EntityManagerFactory;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.FilterType;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.core.task.AsyncTaskExecutor;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.data.repository.config.BootstrapMode;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.orm.jpa.JpaVendorAdapter;
import org.springframework.orm.jpa.LocalContainerEntityManagerFactoryBean;
import org.springframework.orm.jpa.vendor.HibernateJpaVendorAdapter;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.PlatformTransactionManager;

import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.daracl.common.utils.StringUtils;
import com.zaxxer.hikari.HikariDataSource;

/**
 * -----------------------------------------------------------------------------
* @fileName		: JPAConfig.java
* @desc		: jpa 설정.
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */

@EnableJpaRepositories(bootstrapMode = BootstrapMode.LAZY , basePackages = {"com.varsql.web.repository" ,"com.varsql.web.security.repository"}
,includeFilters ={
		@ComponentScan.Filter(type = FilterType.ANNOTATION, value={Repository.class})
})
@EnableJpaAuditing(auditorAwareRef = "customAuditorAware")
public class JPATestConfigurer {

	// 운영 설정(JPAConfigurer, SecurityConfigurer)과 같은 감사(auditing)/암호화/컨텍스트 빈을 테스트에도 등록한다.
	@Bean
	public com.varsql.web.configuration.JPAAuditorAware customAuditorAware() {
		return new com.varsql.web.configuration.JPAAuditorAware();
	}

	@Bean(com.varsql.web.constants.ResourceConfigConstants.APP_PASSWORD_ENCODER)
	public org.springframework.security.crypto.password.PasswordEncoder varsqlPasswordEncoder() {
		return new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
	}

	@Bean
	public com.varsql.web.configuration.ApplicationContextProvider applicationContextProvider() {
		return new com.varsql.web.configuration.ApplicationContextProvider();
	}

	private final Logger logger = LoggerFactory.getLogger(JPATestConfigurer.class);
	
	private DataSource datasource;

    public void dataSource() {
		if(this.datasource != null) return ; 
		
		int mode = 3; // 1 = hikari, 2 = spring, 3 = apacheCommon
		
		ConnectionInfo ci = Configuration.getInstance().getVarsqlDB();
		if(mode == 1) {
			this.datasource= hikariDataSource(ci);
		}else if(mode == 2) {
			this.datasource= springDataSource(ci);
		}else if(mode == 3) {
			this.datasource= apacheCommonDataSource(ci);
		}
    }
    
    @Bean
    public LocalContainerEntityManagerFactoryBean entityManagerFactory() throws IOException {
    	dataSource();
    	
    	ThreadPoolTaskExecutor threadPoolTaskExecutor = new ThreadPoolTaskExecutor();
        threadPoolTaskExecutor.setDaemon(true);
        threadPoolTaskExecutor.afterPropertiesSet();
        
        final LocalContainerEntityManagerFactoryBean em = new LocalContainerEntityManagerFactoryBean();
        em.setBeanName("testLocalContainerEntityManagerFactoryBean");
        em.setPersistenceUnitName("testLocalContainerEntityManagerFactoryBean");
        em.setDataSource(this.datasource);
//        em.setSharedCacheMode(SharedCacheMode.DISABLE_SELECTIVE);
//        em.setValidationMode(ValidationMode.NONE);
       // em.setBeanClassLoader(Thread.currentThread().getContextClassLoader());
        em.setPackagesToScan(new String[] {"com.varsql.web.model" });
        em.setBootstrapExecutor(delayedTaskExecutor());
        
        // native query 사용시 설정. 
//        Resource [] resources  = ResourceUtils.getPackageResources("classpath*:com/varsql/web/repository/xml/*.xml");
//        
//        if(resources.length > 0) {
//	        List<String> xmlList = new ArrayList<>();
//	        for (int i =0 ;i < resources.length;i++) {
//	        	Resource resource = resources[i];
//	        	if(resource != null && resource.exists()) {
//	        		xmlList.add("com/varsql/web/repository/xml/"+resource.getFile().getName());
//	        	}
//			}
//	        
//	        if(xmlList.size()> 0) {
//	        	em.setMappingResources(xmlList.toArray(new String[0]));
//	        }
//        }
        
        final JpaVendorAdapter vendorAdapter = new HibernateJpaVendorAdapter();
        em.setJpaVendorAdapter(vendorAdapter);
        em.setJpaProperties(additionalProperties());

        return em;
    }
    
    @Bean
    public PlatformTransactionManager transactionManager(EntityManagerFactory entityManagerFactory) {
        // Spring 6: FactoryBean 이 만든 EntityManagerFactory 를 주입받는다(직접 getObject() 호출 시 null)
        JpaTransactionManager jpaTransactionManager = new JpaTransactionManager(entityManagerFactory);
        jpaTransactionManager.setPersistenceUnitName("testTransactionManager");
        jpaTransactionManager.setDataSource(this.datasource);
        return jpaTransactionManager;
    }
    
    AsyncTaskExecutor delayedTaskExecutor() {
    	
    	ThreadPoolTaskExecutor threadPoolTaskExecutor = new ThreadPoolTaskExecutor() {
            @Override
            public <T> Future<T> submit(Callable<T> task) {
                return super.submit(() -> {
                    return task.call();
                });
            }
        };
        threadPoolTaskExecutor.setDaemon(true);
        threadPoolTaskExecutor.afterPropertiesSet();
        
        
        return threadPoolTaskExecutor;
    }

    final Properties additionalProperties() {
    	
    	Properties properties = null;
		try {
			
			ResourcePatternResolver resolver = new PathMatchingResourcePatternResolver(Thread.currentThread().getContextClassLoader());
			Resource resource = resolver.getResource(com.varsql.core.configuration.Configuration.getInstance().getHibernateConfig());
			
			PropertiesFactoryBean propertiesFactoryBean = new PropertiesFactoryBean();
			propertiesFactoryBean.setLocation(resource);
			
			propertiesFactoryBean.afterPropertiesSet();
			properties = propertiesFactoryBean.getObject();
			
		} catch (Exception e) {
			logger.warn("Cannot load hibernate config path : {} , msg: {} " , com.varsql.core.configuration.Configuration.getInstance().getHibernateConfig(), e.getMessage(), e);
		}

        final Properties hibernateProperties = new Properties();
        hibernateProperties.setProperty("hibernate.hbm2ddl.auto", "none");
        hibernateProperties.setProperty("hibernate.cache.use_second_level_cache", "false");
        hibernateProperties.setProperty("hibernate.default_batch_fetch_size", "10"); // join할때

       // hibernateProperties.setProperty("hibernate.validator.apply_to_ddl", "false");
        
        
        hibernateProperties.setProperty("org.hibernate.envers.audit_table_prefix", "ZAUD_");	// audit 테이블명 prefix
        hibernateProperties.setProperty("org.hibernate.envers.audit_table_suffix", "");		// suffix
        hibernateProperties.setProperty("org.hibernate.envers.store_data_at_delete", "true");	// delete 전에  모든 필드의 값을 쌓을때

        hibernateProperties.setProperty("hibernate.envers.autoRegisterListeners", "false");	// 감사 로그 등록 여부.
        
        hibernateProperties.setProperty("hibernate.temp.use_jdbc_metadata_defaults", "false");	// jdbc template check 안하기
        hibernateProperties.setProperty("hibernate.integration.envers.enabled", "false");	// envers 설정 
        
        DBVenderType dbType = DBVenderType.getDBType(Configuration.getInstance().getDbType());
        
        
        String dialect = properties.getProperty("hibernate.dialect");
        
        if(!StringUtils.isBlank(dialect)) {
        	hibernateProperties.setProperty("hibernate.dialect", dialect);
        }else {
	        if(DBVenderType.MYSQL.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.MySQLDialect.class.getName());
	        }else if(DBVenderType.SQLSERVER.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.SQLServerDialect.class.getName());
	        }else if(DBVenderType.ORACLE.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.OracleDialect.class.getName());
	        }else if(DBVenderType.POSTGRESQL.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.PostgreSQLDialect.class.getName());
	        }else if(DBVenderType.CUBRID.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.community.dialect.CUBRIDDialect.class.getName());
	        }else if(DBVenderType.DB2.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.DB2Dialect.class.getName());
	        }else if(DBVenderType.MARIADB.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.MariaDBDialect.class.getName());
	        }else if(DBVenderType.TIBERO.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.OracleDialect.class.getName());
	        }else if(DBVenderType.H2.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.H2Dialect.class.getName());
	        }else if(DBVenderType.SYBASE.equals(dbType)) {
	        	hibernateProperties.setProperty("hibernate.dialect", org.hibernate.dialect.SybaseDialect.class.getName());
	        }else {
	        	throw new Error("hibernate.dialect not load dbType : "+ dbType.getDbVenderName());
	        }
        }
        
        logger.info("hibernateProperties : {} ", hibernateProperties);
        
        return hibernateProperties;
    }
    
    
    private DataSource apacheCommonDataSource(ConnectionInfo ci) {
		
		BasicDataSource dataSource = new BasicDataSource();
	    dataSource.setDriverClassName(ci.getJdbcDriverInfo().getDriverClass());
	    dataSource.setUrl(ci.getUrl());
	    dataSource.setUsername(ci.getUsername());
	    dataSource.setPassword(ci.getPassword());
	    dataSource.setMaxTotal(5);
	    dataSource.setMinIdle(3);
	    dataSource.setMaxIdle(ci.getMaxIdle());
	    dataSource.setMaxWaitMillis(60000);
	    dataSource.setValidationQuery(ci.getValidationQuery());
	    dataSource.setTestWhileIdle(true);
	    
	    return dataSource; 
	    
	}

	private DataSource springDataSource(ConnectionInfo ci) {
        DriverManagerDataSource dataSource = new DriverManagerDataSource();
        dataSource.setDriverClassName(ci.getJdbcDriverInfo().getDriverClass());
        dataSource.setUrl(ci.getUrl());
        dataSource.setUsername(ci.getUsername());
        dataSource.setPassword(ci.getPassword());
		return dataSource;
	}

	private DataSource hikariDataSource(ConnectionInfo ci) {
		HikariDataSource dataSource =new HikariDataSource();
		dataSource.setDriverClassName(ci.getJdbcDriverInfo().getDriverClass());
	    dataSource.setJdbcUrl(ci.getUrl());
	    dataSource.setUsername(ci.getUsername());
	    dataSource.setPassword(ci.getPassword());
	    dataSource.setMaximumPoolSize(5);
	    dataSource.setMinimumIdle(2);
	    dataSource.setConnectionTestQuery(ci.getValidationQuery());
	    return dataSource;
    }
}