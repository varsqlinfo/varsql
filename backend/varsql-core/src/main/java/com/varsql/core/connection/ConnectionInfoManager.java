package com.varsql.core.connection;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.Map.Entry;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

import javax.sql.DataSource;

import org.reflections.Reflections;
import org.reflections.scanners.Scanners;
import org.reflections.util.ClasspathHelper;
import org.reflections.util.ConfigurationBuilder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.sql.util.JdbcUtils;
import com.daracl.common.utils.StringUtils;

/**
 * ConnectionInfo Manager - Web-safe (non-blocking) - Serial execution -
 * Reload-safe - Graceful shutdown
 */
public final class ConnectionInfoManager {

    private final int TIMEOUT;
    private final Logger logger = LoggerFactory.getLogger(ConnectionInfoManager.class);

    /** 캐시 */
    private final ConcurrentHashMap<String, ConnectionInfo> connectionConfig = new ConcurrentHashMap<>();

    /** connid별 lock 객체 */
    private final ConcurrentHashMap<String, Object> poolLocks = new ConcurrentHashMap<>();

    /** 순차 실행용 executor (shutdown 용도) */
    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r);
        t.setName("connection-info-executor");
        t.setDaemon(false);
        return t;
    });

    private static final AtomicBoolean shutdownHookAdded = new AtomicBoolean(false);

    private ConnectionInfoDao connectionInfoDao;

    private ConnectionInfoManager() {
        init();
        addShutdownHook();
        int dbNetworkTimeout = Configuration.getInstance().getDbNetworkTimeout();
        TIMEOUT = dbNetworkTimeout > 0 ? dbNetworkTimeout : 60;
    }

    /** connid별 lock 생성/조회 */
    private Object getLock(String connid) {
        return poolLocks.computeIfAbsent(connid, k -> new Object());
    }

    /*
     * =========================================================
     * Public API
     * =========================================================
     */
    public ConnectionInfo getConnectionInfo(String connid) throws ConnectionFactoryException {
        return getConnectionInfo(connid, false);
    }

    /**
     * @param reloadFlag true 면 DAO 에서 다시 읽는다(옛 설정의 풀은 닫는다, {@link ConnectionFactory#reloadConnectionInfo}).
     */
    public ConnectionInfo getConnectionInfo(String connid, boolean reloadFlag) throws ConnectionFactoryException {
        if (reloadFlag) {
            // 풀을 닫는 일이 함께 있어 ConnectionFactory 의 connid 잠금 안에서 한다(잠금 순서 : ConnectionFactory → 이 클래스, createPool 과 같다)
            return ConnectionFactory.getInstance().reloadConnectionInfo(connid);
        }
        // 빠른 경로 : 캐시에 있으면 잠금 없이 돌려준다. 없을 때만 잠금 안에서 다시 확인하고 읽는다(같은 connid 를 동시에 두 번 읽지 않는다)
        ConnectionInfo loaded = connectionConfig.get(connid);
        if (loaded != null) {
            return loaded;
        }
        synchronized (getLock(connid)) {
            ConnectionInfo cached = connectionConfig.get(connid);
            if (cached != null) {
                return cached;
            }

            return readConnectionInfo(connid);
        }
    }

    /*
     * =========================================================
     * Internal Logic
     * =========================================================
     */
    /** DAO 에서 읽어 캐시에 넣는다(캐시에 있어도 다시 읽는다). ConnectionFactory.reloadConnectionInfo 가 connid 잠금 안에서 부른다 */
    ConnectionInfo loadConnectionInfo(String connid) {
        synchronized (getLock(connid)) {
            return readConnectionInfo(connid);
        }
    }

    private ConnectionInfo readConnectionInfo(String connid) {
        try {
        	
        	if (connectionConfig.containsKey(connid)){
                connectionConfig.remove(connid);
            }
        	
            ConnectionInfo connInfo = connectionInfoDao.getConnectionInfo(connid);

            if (connInfo == null) {
                logger.error("connection info not found : {}", connid);
                throw new ConnectionFactoryException("connection info not found : " + connid);
            }

            DataSource dataSource = JdbcUtils.getDataSource(connInfo);

            try (Connection conn = dataSource.getConnection()) {

                JdbcUtils.setNetworkTimeout(conn, connInfo.getType(), TIMEOUT - 5);

                // catalog
                try {
                    connInfo.setDatabaseName(conn.getCatalog());
                } catch (SQLException e) {
                    logger.warn("getCatalog error: {}", e.getMessage());
                }

                // schema
                String schema = "";
                try {
                    schema = conn.getSchema();
                    if (StringUtils.isBlank(schema)) {
                        schema = conn.getMetaData().getUserName();
                    }
                } catch (SQLException e) {
                    try {
                        schema = conn.getMetaData().getUserName();
                    } catch (SQLException ex) {
                        logger.warn("getUserName error: {}", ex.getMessage());
                    }
                }

                // MySQL / MariaDB 는 스키마가 없고 DB(catalog)가 스키마 역할을 한다. getSchema() 가 비어 접속 계정 이름으로 넘어가면
                // "계정@호스트"(예: varsql@172.20.0.1) 가 기본 스키마가 되어 객체 목록이 비어 나온다(2026-12-24 MySQL 8.4 에서 발생)
                DBVenderType venderType = DBVenderType.getDBType(connInfo.getType());
                if ((venderType == DBVenderType.MYSQL || venderType == DBVenderType.MARIADB) && !StringUtils.isBlank(connInfo.getDatabaseName())) {
                    schema = connInfo.getDatabaseName();
                }

                // SQLite 는 스키마도 접속 계정도 없어 비어 있다. 기본 DB 이름인 main 을 스키마로 쓴다(드라이버는 스키마 조건을 무시한다)
                if (venderType == DBVenderType.SQLITE && StringUtils.isBlank(schema)) {
                    schema = "main";
                }

                connInfo.setSchema(schema);

                if (venderType.isUseDatabaseName()) {
                    connInfo.setSchema(connInfo.getDatabaseName());
                }
            }

            connectionConfig.put(connid, connInfo);
            return connInfo;

        } catch (Exception e) {
            throw new ConnectionFactoryException(e);
        }
    }

    /*
     * =========================================================
     * Cache API
     * =========================================================
     */
    public boolean exists(String connid) {
        return connectionConfig.containsKey(connid);
    }

    /** 캐시에 있는 접속 정보(없으면 null, 읽어 오지 않는다). ConnectionFactory 의 잠금 없는 빠른 경로용 */
    public ConnectionInfo getCachedConnectionInfo(String connid) {
        return connectionConfig.get(connid);
    }

    public void remove(String connid) {
        connectionConfig.remove(connid);
    }

    public int size() {
        return connectionConfig.size();
    }

    public Set<Entry<String, ConnectionInfo>> entrySet() {
        return connectionConfig.entrySet();
    }

    /*
     * =========================================================
     * Singleton
     * =========================================================
     */
    private static class FactoryHolder {
        private static final ConnectionInfoManager instance = new ConnectionInfoManager();
    }

    public static ConnectionInfoManager getInstance() {
        return FactoryHolder.instance;
    }

    /*
     * =========================================================
     * Init
     * =========================================================
     */
    private void init() {
    	String connectiondaoPackage = Configuration.getInstance().getConnectiondaoPackage();
        logger.debug("connection info config scan package : {}", connectiondaoPackage);
        
        if(StringUtils.isBlank(connectiondaoPackage)) {
        	return ; 
        }

        try {
        	
        	ClassLoader classLoader = ConnectionInfoManager.class.getClassLoader();

        	ConfigurationBuilder builder = new ConfigurationBuilder();
        	builder.setClassLoaders(new ClassLoader[] { classLoader });
        	builder.setUrls(ClasspathHelper.forPackage(connectiondaoPackage, classLoader));
        	builder.setScanners(Scanners.TypesAnnotated, Scanners.SubTypes);
            
            Reflections reflections = new Reflections(builder);

            Set<Class<?>> types = reflections.getTypesAnnotatedWith(ConnectionInfoConfig.class);

            StringBuilder sb = new StringBuilder();

            for (Class<?> type : types) {
                ConnectionInfoConfig anno = type.getAnnotation(ConnectionInfoConfig.class);

                // 주석이 달린 클래스를 상속한 하위 클래스도 함께 나온다. 직접 단 클래스만 쓴다
                if (anno == null) {
                    logger.debug("skip type without ConnectionInfoConfig annotation: {}", type.getName());
                    continue;
                }

                sb.append("beanType: [").append(anno.beanType()).append("] primary: [").append(anno.primary())
                        .append("] beanName: [").append(anno.beanName()).append("]");

                connectionInfoDao = (ConnectionInfoDao) type.getDeclaredConstructor().newInstance();

                if (anno.primary()) {
                    break;
                }
            }

            if (connectionInfoDao == null) {
                throw new ConnectionFactoryException(VarsqlAppCode.EC_FACTORY_CONNECTION_INFO,
                        "ConnectionInfoDao bean null; " + sb.toString());
            }

        } catch (Exception e) {
            logger.error(e.getMessage(), e);
            throw new ConnectionFactoryException("ConnectionInfoDao bean: " + e.getMessage());
        }
    }

    /*
     * =========================================================
     * Shutdown
     * =========================================================
     */
    private void addShutdownHook() {
        if (shutdownHookAdded.compareAndSet(false, true)) {
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                logger.info("ConnectionInfoManager shutdown start");
                shutdownExecutor(executor, "connectionInfoExecutor");
                logger.info("ConnectionInfoManager shutdown end");
            }));
        }
    }

    private void shutdownExecutor(ExecutorService executor, String name) {
        executor.shutdown();
        try {
            if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                logger.warn("{} not terminated, forcing shutdown", name);
                executor.shutdownNow();
            }
        } catch (InterruptedException e) {
            executor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    public void shutdown() {
        logger.info("ConnectionInfoManager executor shutdown");
        executor.shutdown();
        try {
            if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
                executor.shutdownNow();
            }
        } catch (InterruptedException e) {
            executor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }
}
