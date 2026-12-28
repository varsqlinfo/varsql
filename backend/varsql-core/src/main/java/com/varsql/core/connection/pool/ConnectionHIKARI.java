package com.varsql.core.connection.pool;
import java.sql.Connection;
import java.util.Map;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.sql.util.JdbcUrlValidator;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;

/**
 *
 * @FileName : ConnectionProvider.java
 * @작성자 	 : ytkim
 * @Date	 : 2014. 2. 21.
 * @프로그램설명: pool 셋팅
 * @변경이력	:
 */
public class ConnectionHIKARI extends AbstractConnectionPool{

	private final Logger log = LoggerFactory.getLogger(ConnectionHIKARI.class);
	
	private final static Map<String, HikariDataSource> DATASOURCE = new ConcurrentHashMap<String, HikariDataSource>();

	@Override
	public void createDataSource(ConnectionInfo connInfo) throws ConnectionFactoryException {
		try{
			log.info("!!!!!!!!!!!!!!!!! connection create start !!!!!!!!!!!!!!!!!!!!!!!!!!!");

			String poolName = connInfo.getConnid();

			Map connectionOptions = getConnectionOptions(connInfo.getConnectionOptions());

			// 접속 시 파일 접근 / 코드 실행이 가능한 드라이버 옵션은 막는다
			JdbcUrlValidator.validate(connInfo.getUrl(), connectionOptions);

			HikariConfig config = new HikariConfig();

			config.setJdbcUrl( connInfo.getUrl() );
	        config.setUsername( connInfo.getUsername() );
	        config.setPassword(connInfo.getPassword() );
	        config.setMaximumPoolSize(connInfo.getMaxActive());
	        config.setConnectionTestQuery(connInfo.getValidationQuery());
	        // 최소 유휴 수를 넣지 않으면 Hikari 는 최대 수만큼 커넥션을 늘 열어 둔다
	        config.setMinimumIdle(connInfo.getMinIdle());
	        // 이 시간 동안 쓰지 않은 유휴 커넥션은 닫는다. 커넥션 옵션 IDLE_CONNECTION_EVICT_MINUTES 가 있으면 그 값(분)
	        config.setIdleTimeout(TimeUnit.MINUTES.toMillis(getIdleEvictMinutes(connectionOptions)));
	        // 커넥션 옵션 TRANSACTION_ISOLATION 이 있을 때만 지정한다(없으면 드라이버 기본값)
	        Integer transactionIsolation = findTransactionIsolation(connectionOptions);
	        if (transactionIsolation != null) {
	        	config.setTransactionIsolation(toTransactionIsolationName(transactionIsolation));
	        }
	        // 값이 없으면(0 이하) Hikari 기본값
	        if (connInfo.getConnectionTimeOut() > 0) {
	        	config.setConnectionTimeout(TimeUnit.SECONDS.toMillis(connInfo.getConnectionTimeOut()));
	        }
	        // DB 종류가 정한 기본 속성. 아래 커넥션 옵션에 같은 키가 있으면 그 값으로 바뀐다
	        connInfo.defaultConnectionOptions().forEach(config::addDataSourceProperty);
	        // 커넥션 옵션은 드라이버 속성으로 넘긴다(풀 설정용 키는 뺀다)
	        if (connectionOptions != null) {
	        	for (Object key : connectionOptions.keySet()) {
	        		if (!isPoolOption(key)) {
	        			config.addDataSourceProperty(String.valueOf(key), connectionOptions.get(key));
	        		}
	        	}
	        }

	        /*
	        config.addDataSourceProperty( "cachePrepStmts" , "true" );
	        config.addDataSourceProperty( "prepStmtCacheSize" , "250" );
	        config.addDataSourceProperty( "prepStmtCacheSqlLimit" , "2048" );
	        */

	        config.setPoolName(poolName);

			log.info("openConnectionPool.Config : {}" ,config);

			poolShutdown(connInfo);

			DATASOURCE.put(connInfo.getConnid(),  new HikariDataSource( config ));

			log.info("poolName : {}", poolName);
			log.info("connInfo : {}", connInfo);
			log.info("!!!!!!!!!!!!!!!!! connection end !!!!!!!!!!!!!!!!!!!!!!!!!!!");
		}catch(Exception e){
			throw new ConnectionFactoryException(e.getMessage() , e);
		}
	}

	public Connection getConnection(ConnectionInfo ci) throws ConnectionFactoryException {
		try{
			return DATASOURCE.get(ci.getConnid()).getConnection();
		}catch(Exception e){
			throw new ConnectionFactoryException(e.getMessage() , e);
		}
	}

	public void poolShutdown(ConnectionInfo ci) throws ConnectionFactoryException {
		try{
			if(DATASOURCE.get(ci.getConnid()) != null){
				DATASOURCE.get(ci.getConnid()).close();
			}
		}catch(Exception e){
			log.error("poolShutdown " ,e.getMessage());
			log.error("poolShutdown " ,e);
		}
	}
}
