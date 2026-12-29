package com.varsql.web.app.database.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.util.VarsqlUtils;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;

/**
 * SQL 실행과 결과 받기를 나눈다.
 *
 * 실행 요청은 SQL 을 실행 스레드에 맡기고 잠깐(firstWait) 기다린다. 그 안에 끝나면 결과를 그대로 돌려주고,
 * 끝나지 않으면 "실행 중" 을 돌려준다. 화면은 요청 ID(requid) 로 결과를 계속 물어본다(result).
 *
 * 화면이 물어보지 않게 되면(새로 고침, 브라우저 종료, 네트워크 끊김) 감시 스레드가 그 실행을 취소한다.
 * HTTP 연결이 끊긴 것은 서버가 알 수 없어서(응답을 쓸 때에야 안다) 물어보는 요청을 살아 있다는 신호로 쓴다.
 *
 * 결과는 실행한 사용자(owner)만 받을 수 있다.
 */
@Component
public class SqlExecuteJobManager {

	private final Logger logger = LoggerFactory.getLogger(SqlExecuteJobManager.class);

	/** 실행 중 응답의 body.item.jobStatus 값 */
	public static final String STATUS_RUNNING = "running";

	/** 버려진 실행의 취소를 시도하는 횟수. 취소를 지원하지 않는 DB(HSQLDB, Derby 등)는 몇 번을 해도 멈추지 않는다 */
	static final int MAX_CANCEL_ATTEMPTS = 3;

	/** 동시에 돌릴 수 있는 실행 수(넘으면 실행 요청을 거절한다) */
	static final int MAX_THREADS = 200;

	/** 실행 요청이 결과를 기다리는 시간. 대부분의 SQL 은 이 안에 끝나 한 번의 요청으로 결과를 받는다 */
	@Value("${varsql.sql.execute.first-wait-millis:1500}")
	private volatile long firstWaitMillis = 1500;

	/** 결과 요청이 결과를 기다리는 시간(끝나면 바로 돌려준다) */
	@Value("${varsql.sql.execute.poll-wait-millis:3000}")
	private volatile long pollWaitMillis = 3000;

	/** 화면이 이 시간 동안 물어보지 않으면 버려진 실행으로 보고 취소한다 */
	@Value("${varsql.sql.execute.abandon-millis:60000}")
	private volatile long abandonMillis = 60000;

	/** 감시 주기 */
	@Value("${varsql.sql.execute.watch-interval-millis:5000}")
	private volatile long watchIntervalMillis = 5000;

	private final Map<String, Job> jobs = new ConcurrentHashMap<String, Job>();

	private final AtomicInteger threadSeq = new AtomicInteger();

	// interrupt 는 내장 H2 의 파일 채널을 닫을 수 있어 쓰지 않는다(SqlExecuteManager 참고). 종료 때도 shutdown() 만 한다
	private final ExecutorService executor = new ThreadPoolExecutor(0, MAX_THREADS, 60L, TimeUnit.SECONDS, new SynchronousQueue<Runnable>(), runnable -> {
		Thread thread = new Thread(runnable, "varsql-sql-exec-" + threadSeq.incrementAndGet());
		thread.setDaemon(true);
		return thread;
	});

	private final ScheduledExecutorService watcher = Executors.newSingleThreadScheduledExecutor(runnable -> {
		Thread thread = new Thread(runnable, "varsql-sql-exec-watcher");
		thread.setDaemon(true);
		return thread;
	});

	static class Job {
		final String requid;
		final String owner;
		final long startTime = System.currentTimeMillis();
		final CompletableFuture<ResponseResult<?>> future = new CompletableFuture<ResponseResult<?>>();
		volatile long lastAccess = System.currentTimeMillis();
		volatile boolean abandoned;
		volatile int cancelAttempts;

		Job(String requid, String owner) {
			this.requid = requid;
			this.owner = owner;
		}

		void touch() {
			lastAccess = System.currentTimeMillis();
		}
	}

	@PostConstruct
	void startWatcher() {
		watcher.scheduleWithFixedDelay(() -> {
			try {
				watch();
			} catch (Throwable e) {
				logger.error("sql execute watcher error : {}", e.getMessage(), e);
			}
		}, watchIntervalMillis, watchIntervalMillis, TimeUnit.MILLISECONDS);
	}

	@PreDestroy
	void stop() {
		watcher.shutdown();
		executor.shutdown();
	}

	/**
	 * 실행을 시작하고 firstWait 만큼 결과를 기다린다.
	 *
	 * @param requid 요청 ID(화면이 만든 값)
	 * @param owner 실행한 사용자(viewid)
	 * @param task 실행할 일(SQLServiceImpl.sqlExecute)
	 * @return 끝났으면 실행 결과, 아니면 실행 중 응답
	 */
	public ResponseResult<?> start(String requid, String owner, Callable<ResponseResult<?>> task) throws Exception {
		Job job = new Job(requid, owner);

		// 같은 요청 ID 가 돌고 있으면(누구의 것이든) 새로 실행하지 않는다
		if (jobs.putIfAbsent(requid, job) != null) {
			return VarsqlUtils.failResult(VarsqlAppCode.EC_SQL_EXECUTOR, "sql.execute.job.duplicate", "The request is already running.");
		}

		// 로그인 정보와 언어는 요청 스레드에 묶여 있어 실행 스레드로 넘겨준다
		Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
		Locale locale = ServerMessages.currentLocale();

		try {
			executor.execute(() -> {
				SecurityContext context = SecurityContextHolder.createEmptyContext();
				context.setAuthentication(authentication);
				SecurityContextHolder.setContext(context);
				LocaleContextHolder.setLocale(locale);
				try {
					job.future.complete(task.call());
				} catch (Throwable e) {
					job.future.completeExceptionally(e);
				} finally {
					SecurityContextHolder.clearContext();
					LocaleContextHolder.resetLocaleContext();
				}
			});
		} catch (RejectedExecutionException e) {
			jobs.remove(requid, job);
			logger.warn("sql 실행 스레드가 모두 사용 중이다. requid : {}", requid);
			return VarsqlUtils.failResult(VarsqlAppCode.EC_SQL_EXECUTOR, "sql.execute.job.busy", "Too many SQL statements are running. Try again later.");
		}

		return await(job, firstWaitMillis);
	}

	/**
	 * 결과를 받는다. 아직 실행 중이면 pollWait 만큼 기다렸다가 실행 중 응답을 돌려준다.
	 * 실행한 사용자가 아니면 없는 요청으로 답한다(있는지도 알려 주지 않는다).
	 *
	 * @param requid 요청 ID
	 * @param owner 물어보는 사용자(viewid)
	 */
	public ResponseResult<?> result(String requid, String owner) throws Exception {
		Job job = jobs.get(requid);

		if (job == null || owner == null || !owner.equals(job.owner)) {
			if (job != null) {
				logger.warn("sql 결과 요청 거부(주인이 아님). requid : {}, 요청 사용자 : {}", requid, owner);
			}
			return VarsqlUtils.failResult(VarsqlAppCode.EC_SQL_EXECUTOR, "sql.execute.job.notfound", "The SQL execution was not found. It may have been canceled because the connection was lost.");
		}

		return await(job, pollWaitMillis);
	}

	/** 실행 중인 요청 수(테스트 / 점검용) */
	public int size() {
		return jobs.size();
	}

	private ResponseResult<?> await(Job job, long waitMillis) throws Exception {
		job.touch();
		try {
			ResponseResult<?> result = job.future.get(waitMillis, TimeUnit.MILLISECONDS);
			jobs.remove(job.requid, job);
			return result;
		} catch (TimeoutException e) {
			job.touch();
			Map<String, Object> item = new LinkedHashMap<String, Object>();
			item.put("jobStatus", STATUS_RUNNING);
			item.put("requid", job.requid);
			item.put("elapsed", System.currentTimeMillis() - job.startTime);
			return VarsqlUtils.getResponseResultItemOne(item);
		} catch (ExecutionException e) {
			jobs.remove(job.requid, job);
			Throwable cause = e.getCause();
			if (cause instanceof Exception exception) throw exception;
			throw new RuntimeException(cause);
		}
	}

	/**
	 * 화면이 물어보지 않는 실행을 정리한다.
	 * 끝난 실행은 결과를 버리고, 돌고 있는 실행은 취소한다(끝나지 않으면 주기마다 MAX_CANCEL_ATTEMPTS 번까지 다시 시도한다).
	 */
	void watch() {
		long now = System.currentTimeMillis();
		List<String> cancelTargets = new ArrayList<String>();

		for (Job job : jobs.values()) {
			if (now - job.lastAccess < abandonMillis) continue;

			if (job.future.isDone()) {
				jobs.remove(job.requid, job);
				logger.info("가져가지 않은 sql 실행 결과를 버린다. requid : {}", job.requid);
				continue;
			}

			if (!job.abandoned) {
				job.abandoned = true;
				logger.warn("화면이 {}ms 동안 결과를 묻지 않아 sql 실행을 취소한다. requid : {}, 사용자 : {}", now - job.lastAccess, job.requid, job.owner);
			}

			if (job.cancelAttempts >= MAX_CANCEL_ATTEMPTS) continue;

			if (++job.cancelAttempts == MAX_CANCEL_ATTEMPTS) {
				logger.warn("sql 실행 취소가 듣지 않는다. 더 시도하지 않고 실행이 끝나면 결과를 버린다. requid : {}", job.requid);
			}
			cancelTargets.add(job.requid);
		}

		if (!cancelTargets.isEmpty()) {
			SqlExecuteManager.getInstance().cancelStatements(cancelTargets);
		}
	}

	/** 기다리는 시간 조정(테스트용) */
	void setMillis(long firstWaitMillis, long pollWaitMillis, long abandonMillis) {
		this.firstWaitMillis = firstWaitMillis;
		this.pollWaitMillis = pollWaitMillis;
		this.abandonMillis = abandonMillis;
	}
}
