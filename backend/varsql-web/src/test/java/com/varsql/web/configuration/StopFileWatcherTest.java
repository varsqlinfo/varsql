package com.varsql.web.configuration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * 종료 요청 파일(varsql.stop)로 정상 종료 처리를 부르는지 확인한다.
 */
class StopFileWatcherTest {

	@Test
	void stopFileRunsShutdownThenExit(@TempDir Path home) throws Exception {
		// 이전 실행이 남긴 종료 요청은 시작할 때 지운다
		Files.write(home.resolve(StopFileWatcher.STOP_FILE), new byte[0]);
		List<String> calls = Collections.synchronizedList(new ArrayList<>());
		CountDownLatch done = new CountDownLatch(1);

		Thread thread = StopFileWatcher.start(home, 20, () -> {
			// 종료 처리 중에는 요청 파일은 이미 지워졌고 실행 표시는 아직 있다
			calls.add("shutdown stop=" + Files.exists(home.resolve(StopFileWatcher.STOP_FILE)) + " run=" + Files.exists(home.resolve(StopFileWatcher.RUN_FILE)));
		}, (code) -> {
			calls.add("exit " + code);
			done.countDown();
		});

		assertTrue(thread.isDaemon());
		assertFalse(Files.exists(home.resolve(StopFileWatcher.STOP_FILE)));
		assertEquals(String.valueOf(ProcessHandle.current().pid()), Files.readString(home.resolve(StopFileWatcher.RUN_FILE)));
		Thread.sleep(100);
		assertTrue(calls.isEmpty());

		Files.write(home.resolve(StopFileWatcher.STOP_FILE), new byte[0]);
		assertTrue(done.await(5, TimeUnit.SECONDS));
		assertEquals(List.of("shutdown stop=false run=true", "exit 0"), calls);
		assertFalse(Files.exists(home.resolve(StopFileWatcher.RUN_FILE)));
	}

	@Test
	void shutdownErrorStillExits(@TempDir Path home) throws Exception {
		CountDownLatch done = new CountDownLatch(1);
		int[] exitCode = { -1 };
		StopFileWatcher.start(home, 20, () -> {
			throw new IllegalStateException("fail");
		}, (code) -> {
			exitCode[0] = code;
			done.countDown();
		});
		Files.write(home.resolve(StopFileWatcher.STOP_FILE), new byte[0]);
		assertTrue(done.await(5, TimeUnit.SECONDS));
		assertEquals(1, exitCode[0]);
		assertFalse(Files.exists(home.resolve(StopFileWatcher.RUN_FILE)));
	}
}
