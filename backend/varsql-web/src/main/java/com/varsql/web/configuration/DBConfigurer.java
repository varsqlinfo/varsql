package com.varsql.web.configuration;
import jakarta.annotation.PostConstruct;
import jakarta.persistence.EntityManagerFactory;
import java.time.Duration;

import javax.sql.DataSource;

import org.apache.commons.dbcp2.BasicDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.EnableTransactionManagement;

import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.pool.ConnectionContants;
import com.varsql.web.configuration.scheduler.QuartzConfig;
import com.varsql.web.constants.ResourceConfigConstants;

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
//@ConditionalOnProperty(prefix = "varsql" ,name = "runtime",  havingValue = "test", matchIfMissing = false)
@ConditionalOnExpression("!'true'.equals('${varsql.runtime.test}')")
@EnableTransactionManagement
@Import(value = {
   JPAConfigurer.class,
   QuartzConfig.class
})
public class DBConfigurer {

	private final Logger logger = LoggerFactory.getLogger(DBConfigurer.class);

    private DataSource mainDataSource;

	/** 커넥션 획득 최대 대기 시간 */
	static final Duration MAX_WAIT = Duration.ofSeconds(30);

	/** 유휴 커넥션 검사 주기 기본값(db.xml timebetweenevictionrunsmillis 가 없을 때) */
	static final Duration EVICTION_RUN_INTERVAL = Duration.ofMinutes(1);

	/** min_idle 을 넘는 유휴 커넥션을 닫기까지의 시간(접속 DB 풀의 기본값과 같다) */
	static final Duration SOFT_MIN_EVICTABLE_IDLE = Duration.ofMinutes(ConnectionContants.IDLE_CONNECTION_EVICT_MINUTES);

	/** 검증 쿼리 타임아웃 */
	static final Duration VALIDATION_QUERY_TIMEOUT = Duration.ofSeconds(5);

	@PostConstruct
    public void initialize(){
		ConnectionInfo ci = Configuration.getInstance().getVarsqlDB();
		
		BasicDataSource dataSource = new BasicDataSource();
	    dataSource.setDriverClassName(ci.getJdbcDriverInfo().getDriverClass());
	    // 설치 화면에서 올린 드라이버 jar({설치 경로}/jdbcDriver/meta)가 있으면 거기서도 드라이버를 찾는다. 없으면 이전과 같다
	    if (com.varsql.core.common.util.MetaDbDriverLoader.hasUploadedJars()) {
	    	dataSource.setDriverClassLoader(com.varsql.core.common.util.MetaDbDriverLoader.classLoader());
	    }
	    dataSource.setUrl(ci.getUrl());
	    dataSource.setUsername(ci.getUsername());
	    dataSource.setPassword(ci.getPassword());
	    // 풀 크기(db.xml 값)
	    dataSource.setInitialSize(ci.getInitialSize());
	    dataSource.setMaxTotal(ci.getMaxActive());
	    dataSource.setMinIdle(ci.getMinIdle());
	    dataSource.setMaxIdle(ci.getMaxIdle());

	    // 커넥션 획득 대기. 풀이 모자라면 요청을 오래 붙잡지 않고 실패시킨다(예전 60초)
	    dataSource.setMaxWait(MAX_WAIT);

	    // 커넥션 검증. 대여 시 검증(testOnBorrow, DBCP2 기본 true)은 유지하고, 검증 쿼리가 멈춰도 정해진 시간 안에 끝나게 한다
	    dataSource.setValidationQuery(ci.getValidationQuery());
	    dataSource.setValidationQueryTimeout(VALIDATION_QUERY_TIMEOUT);
	    dataSource.setTestWhileIdle(true);

	    // 유휴 커넥션 정리(evictor). 주기를 정하지 않으면 DBCP2 기본값(-1)이라 evictor 가 돌지 않아 testWhileIdle 이 동작하지 않았다.
	    // min_idle 을 넘는 유휴 커넥션은 정해진 시간 동안 쓰지 않으면 닫는다(방화벽 / DB 쪽 끊김 대비)
	    long evictionRunMillis = ci.getTimebetweenevictionrunsmillis();
	    dataSource.setDurationBetweenEvictionRuns(evictionRunMillis > 0 ? Duration.ofMillis(evictionRunMillis) : EVICTION_RUN_INTERVAL);
	    dataSource.setSoftMinEvictableIdle(SOFT_MIN_EVICTABLE_IDLE);

	    // Oracle 23 드라이버는 setBoolean 값을 BOOLEAN 타입으로 보내, VARCHAR2(1) 칼럼(Quartz 의 IS_DURABLE 등)에 'FALSE' 가 들어가려다
	    // ORA-12899 가 난다(2026-12-24 Oracle Free 23 + ojdbc11 23.26 에서 발생). 예전 드라이버처럼 1 / 0 으로 보내게 한다.
	    // 이 속성을 모르는 예전 드라이버는 무시한다
	    if ("oracle".equalsIgnoreCase(ci.getType())) {
	    	dataSource.addConnectionProperty("oracle.jdbc.sendBooleanAsNativeBoolean", "false");
	    }
	    

		logger.info("=================datasourceconfig info====================");
		logger.info(" driver : {}", ci.getJdbcDriverInfo().getDriverClass());
		logger.info(" url : {}",ci.getUrl());
		logger.info(" username : {} " ,ci.getUsername());
		logger.info("=================datasourceconfig info====================");

		mainDataSource = dataSource;
    }

    @Primary
    @Bean(name = ResourceConfigConstants.APP_DATASOURCE)
    public DataSource dataSource() {
        return mainDataSource;
    }
    
    @Primary
    @Bean(name = ResourceConfigConstants.APP_TRANSMANAGER)
    public PlatformTransactionManager transactionManager(final EntityManagerFactory emf) {
        final JpaTransactionManager transactionManager = new JpaTransactionManager();
        transactionManager.setEntityManagerFactory(emf);
        return transactionManager;
    }

    @Bean(name = ResourceConfigConstants.APP_BATCH_TRANSMANAGER)
    public PlatformTransactionManager batchTransactionManager(final EntityManagerFactory emf) {
    	final JpaTransactionManager transactionManager = new JpaTransactionManager();
    	transactionManager.setEntityManagerFactory(emf);
    	return transactionManager;
    }
}