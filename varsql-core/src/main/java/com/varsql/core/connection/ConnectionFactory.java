package com.varsql.core.connection;

import java.sql.Connection;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.pool.ConnectionPoolInterface;
import com.varsql.core.connection.pool.PoolStatus;
import com.varsql.core.connection.pool.PoolType;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.exception.ConnectionFactoryException;

/**
*
* @FileName  : ConnectionFactory.java
* @프로그램 설명 : Connection Factory
* @Date      : 2018. 2. 13.
* @작성자      : ytkim
* @변경이력 :
*/
public final class ConnectionFactory implements ConnectionContext {

    private final Logger logger = LoggerFactory.getLogger(ConnectionFactory.class);

    private PoolType connectionPoolType = PoolType.DBCP2;

    /** shutdown 관리용 Set */
    private final Set<String> shutdownConnIds = ConcurrentHashMap.newKeySet();

    /** connid별 lock 객체 */
    private final ConcurrentHashMap<String, Object> poolLocks = new ConcurrentHashMap<>();

    /** shutdown hook executor */
    private final ExecutorService shutdownExecutor = Executors.newSingleThreadExecutor();

    private ConnectionFactory() {
        addShutdownHook();
    }

    /** connid별 lock 생성/조회 */
    private Object getLock(String connid) {
        return poolLocks.computeIfAbsent(connid, k -> new Object());
    }

    /** Connection 획득 */
    @Override
    public Connection getConnection(String connid) throws ConnectionFactoryException {
        ConnectionInfo connInfo = createPool(connid);

        if (connInfo != null) {
            if (isShutdown(connid)) {
                throw new ConnectionFactoryException(VarsqlAppCode.EC_DB_POOL_CLOSE, "db connection refused");
            }
            return connectionPoolType.getPoolBean().getConnection(connInfo);
        }
        throw new ConnectionFactoryException("null connection information: " + connid);
    }

    /** Pool 생성 */
    private ConnectionInfo createPool(String connid) throws ConnectionFactoryException {
        synchronized (getLock(connid)) {
            try {
                // 기존 캐시 ConnectionInfo만 사용
                ConnectionInfo connInfo = ConnectionInfoManager.getInstance().getConnectionInfo(connid);

                if (connInfo.isCreateConnectionPool()) {
                    return connInfo;
                }

                // 실제 Pool 생성
                getPoolBean().createDataSource(connInfo);

                // Pool 생성 확인용 최소 Connection
                try (Connection conn = getPoolBean().getConnection(connInfo)) {
                    if (conn == null) {
                        throw new ConnectionFactoryException(VarsqlAppCode.EC_FACTORY_CONNECTION_ERROR,
                                "createConnectionInfo error: [" + connInfo.getConnid() + "]");
                    }
                }

                connInfo.setCreateConnectionPool(true);
                return connInfo;

            } catch (Exception e) {
                logger.error("createConnectionInfo error for connid: {}", connid, e);
                if (e instanceof ConnectionFactoryException) {
                    throw (ConnectionFactoryException) e;
                }
                throw new ConnectionFactoryException(VarsqlAppCode.EC_FACTORY_CONNECTION_ERROR,
                        "createConnectionInfo error: [" + connid + "]", e);
            }
        }
    }

    /** Pool Shutdown */
    public void poolShutdown(String connid) {
        synchronized (getLock(connid)) {
            try {
                logger.info("db pool shutdown: {}", connid);

                if (ConnectionInfoManager.getInstance().exists(connid)) {
                    getPoolBean().poolShutdown(ConnectionInfoManager.getInstance().getConnectionInfo(connid));
                }

                closeMetaDataSource(connid);
                shutdownConnIds.add(connid);
            } catch (Exception e) {
                logger.warn("poolShutdown error for connid {}: {}", connid, e.getMessage());
            }
        }
    }

    /** 모든 Pool Shutdown */
    public void allPoolShutdown() {
        ConnectionInfoManager.getInstance().entrySet().parallelStream()
                .forEach(entry -> poolShutdown(entry.getKey()));

        shutdownExecutor.shutdown();
        try {
            if (!shutdownExecutor.awaitTermination(5, TimeUnit.SECONDS)) {
                shutdownExecutor.shutdownNow();
            }
        } catch (InterruptedException e) {
            shutdownExecutor.shutdownNow();
            Thread.currentThread().interrupt();
        }
    }

    /** MetaDataSource Close */
    public void closeMetaDataSource(String connid) {
        try {
            SQLManager.getInstance().close(connid);
            ConnectionInfoManager.getInstance().remove(connid);
        } catch (Exception e) {
            logger.warn("closeMetaDataSource error for connid {}: {}", connid, e.getMessage());
        }
    }

    /** Pool 상태 확인 */
    @Override
    public boolean isShutdown(String connid) {
        return shutdownConnIds.contains(connid);
    }

    @Override
    public PoolStatus getStatus(String connid) {
        if (isShutdown(connid)) return PoolStatus.SHUTDOWN;

        if (ConnectionInfoManager.getInstance().exists(connid)) {
            ConnectionInfo ci = ConnectionInfoManager.getInstance().getConnectionInfo(connid);
            return ci.isCreateConnectionPool() ? PoolStatus.START : PoolStatus.STOP;
        }
        return PoolStatus.STOP;
    }

    public ConnectionPoolInterface getPoolBean() {
        return connectionPoolType.getPoolBean();
    }

    /** singleton holder */
    private static class FactoryHolder {
        private static final ConnectionFactory instance = new ConnectionFactory();
    }

    public static ConnectionFactory getInstance() {
        return FactoryHolder.instance;
    }

    /** shutdown hook */
    private void addShutdownHook() {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            logger.info("JVM shutdown hook: closing all connection pools...");
            allPoolShutdown();
        }));
    }
    
    /**
     * 특정 connid의 connection pool 초기화
     */
    public void resetConnectionPool(String connid) throws ConnectionFactoryException {
        synchronized (getLock(connid)) {
            // 1. 기존 Pool 종료
            poolShutdown(connid);

            // 2. shutdown 상태 제거
            shutdownConnIds.remove(connid);

            // 3. 새 Pool 생성
            createPool(connid);
        }
    }
}
