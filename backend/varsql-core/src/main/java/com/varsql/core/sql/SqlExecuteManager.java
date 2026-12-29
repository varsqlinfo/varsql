package com.varsql.core.sql;

import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Map.Entry;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.sql.beans.ExecuteStatementInfo;
import com.varsql.core.sql.beans.SqlExecuteBean;
import com.varsql.core.sql.util.JdbcUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: SqlExecuteManager.java
* @desc		: sql execute manager 
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2022. 1. 16. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class SqlExecuteManager {
	
	private final Logger logger = LoggerFactory.getLogger(SqlExecuteManager.class);
	
	private final Map<String, SqlExecuteBean> SQL_EXECUTE_INFO= new ConcurrentHashMap<String, SqlExecuteBean>(); 
	
	/** statement.cancel() 뒤 실행이 끝나기를 기다리는 시간 */
	private volatile long cancelWaitMillis = 3000;

	/** 커넥션을 끊은 뒤 실행이 끝나기를 기다리는 시간 */
	private volatile long abortWaitMillis = 3000;

	/** 물리 소켓을 닫은 뒤 실행이 끝나기를 기다리는 시간 */
	private volatile long socketCloseWaitMillis = 3000;

	/** cancel / abort 호출용(드라이버 호출이 멈춰도 요청 스레드와 다른 실행을 막지 않는다) */
	private final ExecutorService cancelExecutor = Executors.newCachedThreadPool(runnable -> {
		Thread thread = new Thread(runnable, "varsql-sql-cancel");
		thread.setDaemon(true);
		return thread;
	});

	private SqlExecuteManager() {}
	
	public static SqlExecuteManager getInstance() {
		return SqlExecuteManageroHolder.instance;
	}
	
	private static class SqlExecuteManageroHolder {
		private static final SqlExecuteManager instance = new SqlExecuteManager();
	}

	public synchronized void addStatementInfo(SqlExecuteBean seb, ExecuteStatementInfo statement) {
		addStatementInfo(seb, statement, Thread.currentThread().getId());
	}
	
	public synchronized void addStatementInfo(SqlExecuteBean seb, ExecuteStatementInfo statement, long threadId) {
		String requid = seb.getReqUid();
		
		if(requid == null) return ; 
		
		if(!SQL_EXECUTE_INFO.containsKey(requid)) {
			seb.setThreadId(threadId);
			seb.setStartTime(System.currentTimeMillis());
			seb.addStatement(statement);
			SQL_EXECUTE_INFO.put(requid, seb);
		}else {
			SqlExecuteBean running = SQL_EXECUTE_INFO.get(requid);
			// 다른 사용자가 실행 중인 요청 ID 로는 실행을 더하지 못한다(남의 실행에 섞이지 않게 한다)
			if(running != seb && !Objects.equals(running.getOwner(), seb.getOwner())) {
				throw new IllegalStateException("request id is already in use : " + requid);
			}
			running.addStatement(statement);
		}
	}
	
	public SqlExecuteBean getStatementInfo(String requid) {
		if(requid==null) {
			return null; 
		}
		return SQL_EXECUTE_INFO.get(requid);
	}
	
	/**
	 * 실행되고 있는 모든 statement 정보얻기
	 * 
	 * @return
	 */
	public List allExecuteStatements() {
		List reval = new ArrayList();
		
		for (Entry<String, SqlExecuteBean> entry : SQL_EXECUTE_INFO.entrySet()) {
			reval.add(entry.getValue());
        }
		
		return reval;
	}
	
	/**
	 * remove request
	 * 
	 * @param requid
	 */
	public synchronized void removeStatementInfo(String requid) {
		removeStatementInfo(requid, false);
	}
	
	/**
	 * 실행이 끝났을 때 실행 목록에서 뺀다. 그 요청 ID 를 다른 사용자가 실행 중이면 건드리지 않는다
	 * (남의 요청 ID 로 실행을 보냈다 거절된 쪽이 주인의 실행 정보를 지우지 못하게 한다).
	 *
	 * @param requid request uid
	 * @param owner 실행한 사용자(viewid). 없으면 주인 정보가 없는 실행만 뺀다
	 */
	public synchronized void removeStatementInfoOf(String requid, String owner) {
		SqlExecuteBean seb = getStatementInfo(requid);

		if (seb == null || !Objects.equals(seb.getOwner(), owner)) return ;

		SQL_EXECUTE_INFO.remove(requid);
	}

	/**
	 * 그 요청 ID 를 다른 사용자가 실행 중인지
	 *
	 * @param requid request uid
	 * @param owner 확인하는 사용자(viewid)
	 */
	public boolean isRunningByOther(String requid, String owner) {
		SqlExecuteBean seb = getStatementInfo(requid);
		return seb != null && !Objects.equals(seb.getOwner(), owner);
	}

	/**
	 * remove request
	 * 
	 * @param requid request uid
	 * @param statementCancelFlag statement cancel (true = cancel, false = item remove)
	 */
	public synchronized void removeStatementInfo(String requid, boolean statementCancelFlag) {
		if(requid==null) return ; 
		
		if(statementCancelFlag) {
			SqlExecuteBean seb = getStatementInfo(requid);
			
			if(seb == null) return ; 
			
			if (seb.getExecuteStatements() != null) {
				for(ExecuteStatementInfo executeStatementInfo : seb.getExecuteStatements()) {
					try {
						Statement statement =  executeStatementInfo.getStatement();
						if(statement != null && !statement.isClosed()) {
							statement.cancel();
							JdbcUtils.close(statement);
						}
					} catch (SQLException e) {
						// ignore 
					}
				} 
			}
		}
		SQL_EXECUTE_INFO.remove(requid);
	}
	
	/**
	 * 실행 취소.
	 * 1) statement.cancel() 을 부르고 실행이 끝나기를 기다린다.
	 * 2) 그래도 끝나지 않으면(드라이버가 취소를 지원하지 않거나 DB 가 응답하지 않을 때) 커넥션을 강제로 끊는다(Connection.abort).
	 *    DB 응답을 기다리던 실행 스레드는 오류를 받고 빠져나오고, 끊긴 커넥션은 풀에서 버려진다.
	 *
	 * 3) 그래도 끝나지 않으면(드라이버의 abort 가 실행 중인 연결의 잠금에 막힐 때) 커넥션의 물리 소켓을 닫는다.
	 *    소켓 읽기에 멈춰 있던 실행 스레드가 오류를 받고 빠져나온다. 소켓이 없는 드라이버는 할 수 있는 일이 없다.
	 *
	 * 실행 목록에서는 실행한 쪽이 끝났을 때(removeStatementInfo)만 빠진다. 끝내 멈추지 않은 실행은 목록에 남아 다시 취소할 수 있다.
	 * Java 21 은 Thread.stop() 을 쓸 수 없고, interrupt 는 DB 응답 대기를 깨우지 못하면서 내장 H2 의 파일 채널을 닫을 수 있어 쓰지 않는다.
	 *
	 * @param requid
	 */
	public void cancelStatementInfo(String requid) {
		cancelStatements(Collections.singletonList(requid));
	}

	/**
	 * 여러 실행을 함께 취소한다(기다리는 시간은 건수와 관계없이 한 번).
	 *
	 * @param requids
	 */
	public void cancelStatements(Collection<String> requids) {
		Map<String, SqlExecuteBean> targets = new LinkedHashMap<String, SqlExecuteBean>();

		for (String requid : requids) {
			SqlExecuteBean seb = getStatementInfo(requid);
			logger.info("cancel : {} , seb : {}", requid, seb);
			if (seb != null) {
				targets.put(requid, seb);
			}
		}

		if (targets.isEmpty()) return ;

		// 1. statement cancel. 드라이버의 cancel() 이 돌아오지 않을 수 있어 별도 스레드에서 부른다(잠금을 잡지 않는다)
		for (SqlExecuteBean seb : targets.values()) {
			final List<ExecuteStatementInfo> statements = snapshot(seb);
			cancelExecutor.execute(() -> cancelStatements(statements));
		}

		waitFinished(targets, cancelWaitMillis);

		if (targets.isEmpty()) return ;

		// 2. 취소가 듣지 않은 실행은 커넥션을 끊는다
		for (Entry<String, SqlExecuteBean> entry : targets.entrySet()) {
			logger.warn("statement cancel 로 끝나지 않아 커넥션을 끊는다. requid : {}, thread id : {}", entry.getKey(), entry.getValue().getThreadId());
			final List<ExecuteStatementInfo> statements = snapshot(entry.getValue());
			cancelExecutor.execute(() -> abortConnections(statements));
		}

		waitFinished(targets, abortWaitMillis);

		if (targets.isEmpty()) return ;

		// 3. 커넥션 끊기도 듣지 않은 실행은 물리 소켓을 닫는다
		boolean socketClosed = false;
		for (Entry<String, SqlExecuteBean> entry : targets.entrySet()) {
			boolean closed = closeConnectionSockets(snapshot(entry.getValue()));
			socketClosed |= closed;
			logger.warn("커넥션 끊기로 끝나지 않아 물리 소켓을 닫는다. requid : {}, thread id : {}, 소켓 닫음 : {}", entry.getKey(), entry.getValue().getThreadId(), closed);
		}

		if (socketClosed) {
			waitFinished(targets, socketCloseWaitMillis);
		}

		for (Entry<String, SqlExecuteBean> entry : targets.entrySet()) {
			logger.warn("물리 소켓까지 닫았지만 실행이 끝나지 않았다(실행 목록에 남긴다). requid : {}, thread id : {}", entry.getKey(), entry.getValue().getThreadId());
		}
	}

	/**
	 * 주인(owner)이 실행한 것만 취소한다. 다른 사용자의 실행과 주인 정보가 없는 실행(배치 등)은 건드리지 않는다.
	 *
	 * @param requids
	 * @param owner 요청한 사용자(viewid)
	 */
	public void cancelStatements(Collection<String> requids, String owner) {
		if (owner == null) return ;

		List<String> owned = new ArrayList<String>();
		for (String requid : requids) {
			SqlExecuteBean seb = getStatementInfo(requid);
			if (seb == null) continue;

			if (owner.equals(seb.getOwner())) {
				owned.add(requid);
			} else {
				logger.warn("cancel 거부(주인이 아님). requid : {}, 요청 사용자 : {}", requid, owner);
			}
		}

		if (!owned.isEmpty()) cancelStatements(owned);
	}

	/**
	 * 실행 중인 SQL 전체 취소
	 */
	public void allCancel() {
		cancelStatements(new ArrayList<String>(SQL_EXECUTE_INFO.keySet()));
	}

	/** 실행 스레드가 statement 를 더하는 중에도 안전하게 읽도록 복사한다 */
	private synchronized List<ExecuteStatementInfo> snapshot(SqlExecuteBean seb) {
		List<ExecuteStatementInfo> statements = seb.getExecuteStatements();
		return statements == null ? new ArrayList<ExecuteStatementInfo>() : new ArrayList<ExecuteStatementInfo>(statements);
	}

	private void cancelStatements(List<ExecuteStatementInfo> statements) {
		for (ExecuteStatementInfo info : statements) {
			try {
				Statement statement = info.getStatement();
				if (statement != null && !statement.isClosed()) {
					statement.cancel();
				}
			} catch (Throwable e) {
				logger.warn("statement cancel error : {}", e.getMessage());
			}
		}
	}

	private void abortConnections(List<ExecuteStatementInfo> statements) {
		for (ExecuteStatementInfo info : statements) {
			try {
				info.abortConnection();
			} catch (Throwable e) {
				logger.error("connection abort error : {}", e.getMessage());
			}
		}
	}

	/** 소켓을 하나라도 닫았으면 true. Socket.close() 는 드라이버 잠금과 무관해 바로 돌아온다 */
	private boolean closeConnectionSockets(List<ExecuteStatementInfo> statements) {
		boolean closed = false;
		for (ExecuteStatementInfo info : statements) {
			try {
				closed |= info.closeConnectionSocket();
			} catch (Throwable e) {
				logger.error("connection socket close error : {}", e.getMessage());
			}
		}
		return closed;
	}

	/** 실행이 끝나(목록에서 빠져) targets 에서 지워지기를 기다린다. 남은 것은 아직 실행 중이다 */
	private void waitFinished(Map<String, SqlExecuteBean> targets, long waitMillis) {
		long end = System.currentTimeMillis() + waitMillis;

		while (true) {
			// 같은 requid 로 새 실행이 올라와 있으면 취소한 실행은 이미 끝난 것이다
			targets.entrySet().removeIf(entry -> SQL_EXECUTE_INFO.get(entry.getKey()) != entry.getValue());

			if (targets.isEmpty() || System.currentTimeMillis() >= end) return ;

			try {
				Thread.sleep(50);
			} catch (InterruptedException e) {
				Thread.currentThread().interrupt();
				return ;
			}
		}
	}

	/** 기다리는 시간 조정(테스트용) */
	void setWaitMillis(long cancelWaitMillis, long abortWaitMillis) {
		this.cancelWaitMillis = cancelWaitMillis;
		this.abortWaitMillis = abortWaitMillis;
		this.socketCloseWaitMillis = abortWaitMillis;
	}
}
