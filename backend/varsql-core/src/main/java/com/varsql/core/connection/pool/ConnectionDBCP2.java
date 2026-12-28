package com.varsql.core.connection.pool;

import java.sql.Connection;
import java.sql.Driver;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Duration;
import java.util.Arrays;
import java.util.Iterator;
import java.util.Map;
import java.util.Properties;

import org.apache.commons.dbcp2.ConnectionFactory;
import org.apache.commons.dbcp2.DriverConnectionFactory;
import org.apache.commons.dbcp2.DriverManagerConnectionFactory;
import org.apache.commons.dbcp2.PoolableConnection;
import org.apache.commons.dbcp2.PoolableConnectionFactory;
import org.apache.commons.dbcp2.PoolingDriver;
import org.apache.commons.pool2.impl.GenericObjectPool;
import org.apache.commons.pool2.impl.GenericObjectPoolConfig;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.util.JdbcDriverLoader;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.sql.util.JdbcUrlValidator;

/**
 *
 * @FileName : ConnectionProvider.java
 * @작성자 	 : ytkim
 * @Date	 : 2014. 2. 21.
 * @프로그램설명: pool 셋팅
 * @변경이력	:
 */
public class ConnectionDBCP2 extends AbstractConnectionPool{

	private static final String POOL_DRIVER = "org.apache.commons.dbcp2.PoolingDriver";

	protected final String DBCP_JDBC_PREFIX= "jdbc:apache:commons:dbcp:";

	private final Logger logger = LoggerFactory.getLogger(ConnectionDBCP2.class);

	private PoolingDriver driver;

	public ConnectionDBCP2() {
		 //커넥션 풀을 제공하는 jdbc 드라이버를 등록.
        try {
			Class.forName(POOL_DRIVER);
		} catch (ClassNotFoundException e) {
			logger.error("ConnectionDBCP2 ClassNotFoundException" ,e);
		}

        try {
			driver = (PoolingDriver) DriverManager.getDriver(DBCP_JDBC_PREFIX);
		} catch (SQLException e) {
			logger.error("ConnectionDBCP2 SQLException" ,e);
		}
	}

	@Override
	public void createDataSource(ConnectionInfo connInfo) throws ConnectionFactoryException {

		logger.info("!!!!!!!!!!!!!!!!! connection create start  !!!!!!!!!!!!!!!!!!!!!!!!!!!");

		try{
			String poolName = connInfo.getConnid();
			Map connectionOptions = getConnectionOptions(connInfo.getConnectionOptions());
			// 풀 설정용 키(IDLE_CONNECTION_EVICT_MINUTES, TRANSACTION_ISOLATION)는 빼고 드라이버 속성으로 넘긴다
			Properties properties = setConnectionOption(connInfo, connectionOptions);

			// 접속 시 파일 접근 / 코드 실행이 가능한 드라이버 옵션은 막는다
			JdbcUrlValidator.validate(connInfo.getUrl(), properties);

			Driver dbDriver = JdbcDriverLoader.getInstance().load(connInfo.getJdbcDriverInfo());

			ConnectionFactory connectionFactory;
			if(dbDriver==null) {
				connectionFactory = new DriverManagerConnectionFactory(connInfo.getUrl(), properties);
			}else {
				connectionFactory = new DriverConnectionFactory(dbDriver, connInfo.getUrl(), properties);
			}

			 //DBCP가 커넥션 풀에 커넥션을 보관할때 사용하는 PoolableConnectionFactory 생성
	        //실제로 내부적으로 커넥션을 담고있고 커넥션을 관리하는데 기능을 제공한다. ex)커넥션을 close하면 종료하지 않고 커넥션 풀에 반환
	        PoolableConnectionFactory poolableConnFactory = new PoolableConnectionFactory(connectionFactory, null);

	        // 커넥션 옵션 TRANSACTION_ISOLATION 이 있으면 그 값, 없으면 READ_COMMITTED
	        poolableConnFactory.setDefaultTransactionIsolation(getTransactionIsolation(connectionOptions));
	        //커넥션이 유효한지 확인할때 사용하는 쿼리를 설정한다.
	        poolableConnFactory.setValidationQuery(connInfo.getValidationQuery());

	      //커넥션 풀의 설정 정보를 생성한다.
	        GenericObjectPoolConfig poolConfig = new GenericObjectPoolConfig();
	        //유휴 커넥션 검사 주기
	        poolConfig.setTimeBetweenEvictionRuns(Duration.ofMillis(1000L * 60L * 1L));
	        // 이 시간 동안 쓰지 않은 유휴 커넥션은 닫는다(기본 30분). 커넥션 옵션 IDLE_CONNECTION_EVICT_MINUTES 가 있으면 그 값(분)
	        poolConfig.setMinEvictableIdleDuration(Duration.ofMinutes(getIdleEvictMinutes(connectionOptions)));
	        //풀에 있는 커넥션이 유효한지 검사 유무 설정
	        
	        if(connInfo.isTestWhileIdle()){
	        	poolConfig.setTestWhileIdle(true);
	        }
	        
	        //커넥션 최소갯수 설정
	        poolConfig.setMinIdle(connInfo.getMinIdle());
	        poolConfig.setMaxIdle(connInfo.getMaxIdle());
	        
	        //커넥션 최대 갯수 설정
	        poolConfig.setMaxTotal(connInfo.getMaxActive());

	        // 커넥션을 기다리는 최대 시간. 무한 대기(DBCP2 기본)면 풀 종료 / 초기화와 겹친 요청이 닫힌 풀에서 돌아오지 않는다
	        poolConfig.setMaxWait(Duration.ofMillis(connInfo.getMaxWait() > 0 ? connInfo.getMaxWait() : ConnectionContants.DEFAULT_MAX_WAIT_MILLIS));

	        //커넥션 풀 생성. 인자로는 위에서 생성한  PoolabeConnectionFactory와 GenericObjectPoolConfig를 사용한다.
	        GenericObjectPool<PoolableConnection> connectionPool = new GenericObjectPool<PoolableConnection>(poolableConnFactory, poolConfig);

	        //PoolabeConnectionFactory에도 커넥션 풀을 연결
	        poolableConnFactory.setPool(connectionPool);
	        
			if(Arrays.stream(driver.getPoolNames()).anyMatch(poolName::equals)) {
	        	poolShutdown(poolName);
	        }

	        //위에서 커넥션 풀 드라이버에 생성한 커넥션 풀을 등룍한다. 이름은 cp이다.
	        driver.registerPool(poolName, connectionPool);

	        logger.debug("poolName : {}", poolName);
			logger.debug("poolConfig : {}", poolConfig);


		}catch(Exception e){
			throw new ConnectionFactoryException(e.getMessage() , e);
		}
		logger.info("!!!!!!!!!!!!!!!!! connection create  end !!!!!!!!!!!!!!!!!!!!!!!!!!!");
	}

	@Override
	public Connection getConnection(ConnectionInfo connInfo) throws ConnectionFactoryException {
		try{
			// 등록된 PoolingDriver 에 바로 요청한다. DriverManager.getConnection 은 요청마다 등록된 드라이버를 모두 훑고
			// 호출 클래스로더 검사를 한다. 풀이 없으면 둘 다 SQLException(아래에서 같은 처리)
			if (driver != null) {
				Connection conn = driver.connect(DBCP_JDBC_PREFIX + connInfo.getConnid(), null);
				if (conn != null) {
					return conn;
				}
			}
			return DriverManager.getConnection(DBCP_JDBC_PREFIX+connInfo.getConnid());
		}catch(Exception e){
			String [] poolNames = driver.getPoolNames();
			String connid = connInfo.getConnid();

			if(Arrays.stream(poolNames).anyMatch(connid::equals)) {
				throw new ConnectionFactoryException(e.getMessage() , e);
			}

			throw new ConnectionFactoryException(VarsqlAppCode.EC_DB_POOL_CLOSE, e.getMessage(), e);
		}
	}

	public void poolShutdown(String nm) throws ConnectionFactoryException {
		try{
			logger.info("poolShutdown start connid: {}", nm);
			driver.closePool(nm);
			logger.info("poolName stop");
		}catch(Exception e){
			logger.error("poolName : {}", nm , e);
		}
	}

	@Override
	public synchronized void poolShutdown(ConnectionInfo connInfo) throws ConnectionFactoryException {
		poolShutdown(connInfo.getConnid());

	}

	/**
	 * 커넥션 옵션 정보 셋팅
	 * @Method Name  : setConnectionOption
	 * @Author : ytkim
	 * @Method desc :
	 * @History :
	 * @param ci
	 * @return
	 */
	Properties setConnectionOption(ConnectionInfo ci, Map customInfo) {

		Properties p =new Properties();

		// 계정이 없는 DB(SQLite 등)는 값이 null 이다(Oracle 저장소는 빈 값을 null 로 저장한다). Properties 는 null 을 받지 못한다
		if(ci.getUsername() != null) p.setProperty("user", ci.getUsername());
		if(ci.getPassword() != null) p.setProperty("password", ci.getPassword());

		// DB 종류가 정한 기본 속성. 아래 커넥션 옵션에 같은 키가 있으면 그 값으로 바뀐다
		ci.defaultConnectionOptions().forEach(p::setProperty);

		if(customInfo != null){
			Iterator iter = customInfo.keySet().iterator();
			Object key = null;
			while(iter.hasNext()){
				key = iter.next();
				if (isPoolOption(key)) {
					continue;
				}
				p.setProperty(String.valueOf(key), String.valueOf(customInfo.get(key)));
			}
		}

		return p;
	}
}
