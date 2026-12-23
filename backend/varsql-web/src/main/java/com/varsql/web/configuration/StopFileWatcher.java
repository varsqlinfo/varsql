package com.varsql.web.configuration;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.function.IntConsumer;

import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;

/**
 * 종료 요청 파일로 서버를 정상 종료한다 (java -jar 로 띄웠을 때만. 외부 Tomcat 에서는 쓰지 않는다).
 *
 * Windows 에는 창 없이 떠 있는 java 프로세스를 정상 종료시키는 신호가 없어서(taskkill /F 는 강제 종료라
 * 종료 처리(ShutdownHookConfiguration)가 불리지 않고 내부 DB 파일이 깨질 수 있다) 파일로 요청을 받는다.
 *
 * <ul>
 *   <li>{설치 경로}/varsql.run  : 떠 있는 동안 있다(내용은 pid). 종료 처리가 끝나면 지운다.</li>
 *   <li>{설치 경로}/varsql.stop : 이 파일이 생기면 파일을 지우고(요청을 받았다는 표시) 정상 종료한다. bin/stop.bat 이 만든다.</li>
 * </ul>
 * 설치 경로에 파일을 만들 수 있는 사람만 종료시킬 수 있다(프로세스를 죽일 수 있는 권한과 같다). 네트워크로는 받지 않는다.
 */
public final class StopFileWatcher {

	public static final String RUN_FILE = "varsql.run";

	public static final String STOP_FILE = "varsql.stop";

	private static final long POLL_MILLIS = 1000;

	private StopFileWatcher() {
	}

	/** main 에서 부른다 : 종료 요청 파일을 지켜보다가 생기면 context 를 닫고 JVM 을 끝낸다 */
	public static Thread start(ConfigurableApplicationContext context, Path home) {
		return start(home, POLL_MILLIS, () -> SpringApplication.exit(context), System::exit);
	}

	/**
	 * @param shutdown 정상 종료 처리(끝날 때까지 기다린다)
	 * @param exit     종료 처리 뒤에 부른다(JVM 종료)
	 */
	static Thread start(Path home, long pollMillis, Runnable shutdown, IntConsumer exit) {
		Path runFile = home.resolve(RUN_FILE);
		Path stopFile = home.resolve(STOP_FILE);
		try {
			Files.createDirectories(home);
			// 이전 실행이 남긴 종료 요청으로 바로 꺼지지 않게 한다
			Files.deleteIfExists(stopFile);
			Files.write(runFile, String.valueOf(ProcessHandle.current().pid()).getBytes(StandardCharsets.UTF_8));
		} catch (IOException e) {
			System.out.println("stop file watcher is not started : " + e.getMessage());
			return null;
		}

		Thread thread = new Thread(() -> {
			try {
				while (!Files.exists(stopFile)) {
					Thread.sleep(pollMillis);
				}
			} catch (InterruptedException e) {
				return;
			}
			System.out.println("stop requested by " + stopFile);
			int code = 0;
			try {
				// 요청을 받았다는 표시로 먼저 지운다(stop.bat 이 이것을 기다린다)
				Files.deleteIfExists(stopFile);
				shutdown.run();
			} catch (Exception e) {
				code = 1;
				System.out.println("shutdown error : " + e.getMessage());
			} finally {
				// 종료 처리가 끝났다는 표시
				try {
					Files.deleteIfExists(runFile);
				} catch (IOException e) {
					// 지우지 못해도 종료한다
				}
			}
			exit.accept(code);
		}, "varsql-stop-file-watcher");
		thread.setDaemon(true);
		thread.start();
		return thread;
	}
}
