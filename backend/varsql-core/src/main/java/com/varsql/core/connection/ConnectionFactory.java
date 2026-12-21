package com.varsql.core.connection;

import java.sql.Connection;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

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
 */
public final class ConnectionFactory implements ConnectionContext {

    private final Logger logger = LoggerFactory.getLogger(ConnectionFactory.class);

    private PoolType connectionPoolType = PoolType.DBCP2;

    /** shutdown 상태인 connid */
    private final Set<String> shutdownConnIds = ConcurrentHashMap.newKeySet();

    /** connid별 lock 객체 */
    private final ConcurrentHashMap<String, Object> poolLocks = new ConcurrentHashMap<>();

    /** 전체 shutdown 여부 */
    private volatile boolean shuttingDown = false;

    private ConnectionFactory() {
        addShutdownHook();
    }

    /* =========================================================
     * Lock
     * ========================================================= */
    private Object getLock(String connid) {
        return poolLocks.computeIfAbsent(connid, k -> new Object());
    }

    /* =========================================================
     * Connection
     * ========================================================= */
    @Override
    public Connection getConnection(String connid) throws ConnectionFactoryException {

        if (shuttingDown) {
            throw new ConnectionFactoryException(
                VarsqlAppCode.EC_DB_POOL_CLOSE,
                "ConnectionFactory is shutting down"
            );
        }

        // 종료한 connid 는 풀을 만들기 전에 거부한다(예전에는 접속 정보를 다시 읽고 풀을 만든 뒤 거부했다). 다시 쓰려면 resetConnectionPool
        if (isShutdown(connid)) {
            throw refused();
        }

        ConnectionInfo connInfo = createPool(connid);

        if (isShutdown(connid)) {
            throw refused();
        }

        return connectionPoolType.getPoolBean().getConnection(connInfo);
    }

    private static ConnectionFactoryException refused() {
        return new ConnectionFactoryException(VarsqlAppCode.EC_DB_POOL_CLOSE, "db connection refused");
    }

    /* =========================================================
     * Pool Create
     * ========================================================= */
    private ConnectionInfo createPool(String connid) throws ConnectionFactoryException {
        // 빠른 경로 : 접속 정보가 캐시에 있고 풀을 이미 만들었으면 잠금 없이 돌려준다(커넥션을 받을 때마다 connid 잠금을 잡지 않는다).
        // createConnectionPool 은 volatile 이고 풀을 등록한 뒤에 true 가 된다. 풀을 닫을 때는 닫기 전에 false 로 내리므로
        // 닫히는 중에 들어온 요청은 아래 잠금 경로에서 종료가 끝나길 기다린다.
        ConnectionInfo created = ConnectionInfoManager.getInstance().getCachedConnectionInfo(connid);
        if (created != null && created.isCreateConnectionPool()) {
            return created;
        }

        synchronized (getLock(connid)) {
            // 잠금을 기다리는 사이 종료됐으면 접속 정보를 다시 읽거나 풀을 만들지 않고 거부한다(resetConnectionPool 은 종료 표시를 지운 뒤 부른다)
            if (isShutdown(connid)) {
                throw refused();
            }
            try {
                ConnectionInfo connInfo = ConnectionInfoManager.getInstance().getConnectionInfo(connid);

                if (connInfo.isCreateConnectionPool()) {
                    return connInfo;
                }

                getPoolBean().createDataSource(connInfo);

                try (Connection conn = getPoolBean().getConnection(connInfo)) {
                    if (conn == null) {
                        throw new ConnectionFactoryException(
                            VarsqlAppCode.EC_FACTORY_CONNECTION_ERROR,
                            "createConnectionInfo error : [" + connInfo.getConnid() + "]"
                        );
                    }
                }

                connInfo.setCreateConnectionPool(true);
                return connInfo;

            } catch (Exception e) {
                logger.error("createConnectionInfo error for connid: {}", connid, e);
                if (e instanceof ConnectionFactoryException) {
                    throw (ConnectionFactoryException) e;
                }
                throw new ConnectionFactoryException(
                    VarsqlAppCode.EC_FACTORY_CONNECTION_ERROR,
                    "createConnectionInfo error : [" + connid + "]",
                    e
                );
            }
        }
    }

    /* =========================================================
     * Pool Shutdown
     * ========================================================= */
    public void poolShutdown(String connid) {
        synchronized (getLock(connid)) {
            try {
                if (shutdownConnIds.contains(connid)) {
                    return;
                }

                logger.info("db pool shutdown start: {}", connid);

                if (ConnectionInfoManager.getInstance().exists(connid)) {
                    ConnectionInfo connInfo = ConnectionInfoManager.getInstance().getConnectionInfo(connid);
                    // 먼저 내려야 createPool 빠른 경로가 닫히는 풀을 돌려주지 않는다(잠금 경로에서 이 종료가 끝나길 기다린다)
                    connInfo.setCreateConnectionPool(false);
                    getPoolBean().poolShutdown(connInfo);
                }
                
                logger.info("db pool shutdown end: {}", connid);

                closeMetaDataSource(connid);
                shutdownConnIds.add(connid);

            } catch (Exception e) {
                logger.warn("poolShutdown error for connid {}: {}", connid, e.getMessage(), e);
            }
            // 잠금 객체는 지우지 않는다. 잡고 있는 잠금을 지우면 이 잠금을 기다리던 요청과 새 잠금을 받은 요청이
            // 동시에 같은 connid 의 풀을 만들 수 있다(resetConnectionPool 도 이 잠금 안에서 다시 만든다). connid 수만큼만 남는다
        }
    }

    /* =========================================================
     * All Pool Shutdown (Tomcat-safe)
     * ========================================================= */
    public void allPoolShutdown() {

        if (shuttingDown) return;
        shuttingDown = true;

        logger.info("db pool allPoolShutdown start");

        for (var entry : ConnectionInfoManager.getInstance().entrySet()) {
            poolShutdown(entry.getKey());
        }

        logger.info("db pool allPoolShutdown end");
    }

    /* =========================================================
     * MetaData
     * ========================================================= */
    public void closeMetaDataSource(String connid) {
        try {
            SQLManager.getInstance().close(connid);
            ConnectionInfoManager.getInstance().remove(connid);
        } catch (Exception e) {
            logger.warn("closeMetaDataSource error for connid {}: {}", connid, e.getMessage());
        }
    }

    /* =========================================================
     * Status
     * ========================================================= */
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

    /* =========================================================
     * Reload
     * ========================================================= */
    /**
     * 접속 정보를 DAO 에서 다시 읽는다(관리자가 DB 설정을 바꾼 뒤, ConnectionInfoManager.getConnectionInfo(connid, true)).
     * <ul>
     *   <li>옛 설정으로 만든 풀과 메타 조회용 DataSource 는 닫고 캐시를 지운 뒤 다시 읽는다. 새 풀은 다음 요청 때 새 설정으로 만든다</li>
     *   <li>읽기에 실패하면 예외를 던지고 캐시는 비워 둔다(다음 요청에서 다시 읽는다)</li>
     *   <li>종료(poolShutdown)한 connid 의 종료 표시는 그대로 둔다(다시 쓰려면 resetConnectionPool)</li>
     * </ul>
     * 예전에는 reload 값을 쓰지 않아 설정을 바꿔도 풀 초기화 / 재시작 전까지 옛 설정으로 접속했다.
     */
    public ConnectionInfo reloadConnectionInfo(String connid) throws ConnectionFactoryException {
        synchronized (getLock(connid)) {
            ConnectionInfo old = ConnectionInfoManager.getInstance().getCachedConnectionInfo(connid);
            if (old != null) {
                boolean created = old.isCreateConnectionPool();
                // 빠른 경로가 닫히는 풀을 돌려주지 않도록 먼저 내린다
                old.setCreateConnectionPool(false);
                if (created) {
                    try {
                        getPoolBean().poolShutdown(old);
                    } catch (Exception e) {
                        logger.warn("reload pool shutdown error for connid {}: {}", connid, e.getMessage());
                    }
                }
            }
            closeMetaDataSource(connid);
            logger.info("connection info reload : {}", connid);
            return ConnectionInfoManager.getInstance().loadConnectionInfo(connid);
        }
    }

    /* =========================================================
     * Reset
     * ========================================================= */
    public void resetConnectionPool(String connid) throws ConnectionFactoryException {

        if (shuttingDown) {
            throw new ConnectionFactoryException(
                VarsqlAppCode.EC_DB_POOL_CLOSE,
                "reset not allowed during shutdown"
            );
        }

        synchronized (getLock(connid)) {
            poolShutdown(connid);
            shutdownConnIds.remove(connid);
            createPool(connid);
        }
    }

    /* =========================================================
     * Singleton
     * ========================================================= */
    private static class FactoryHolder {
        private static final ConnectionFactory instance = new ConnectionFactory();
    }

    public static ConnectionFactory getInstance() {
        return FactoryHolder.instance;
    }

    /* =========================================================
     * JVM Shutdown Hook
     * ========================================================= */
    private void addShutdownHook() {
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            logger.info("JVM shutdown hook: closing all connection pools...");
            allPoolShutdown();
        }));
    }
}
