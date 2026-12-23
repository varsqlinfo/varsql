package com.varsql.web.configuration;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * 종료할 때 내부 DB(H2 파일)를 디스크에 내려 쓰는지 확인한다.
 */
class ShutdownHookConfigurationTest {

	@Test
	void checkpointWritesH2FileAndKeepsData(@TempDir Path dir) throws Exception {
		String url = "jdbc:h2:file:" + dir.resolve("meta").toString().replace('\\', '/');
		try (Connection conn = DriverManager.getConnection(url, "sa", "pw"); Statement st = conn.createStatement()) {
			st.execute("create table t1 (id int primary key, name varchar(20))");
			st.execute("insert into t1 values (1, 'a')");
			// 접속이 열려 있는 동안(서버가 도는 중)에도 내려 쓴다
			assertTrue(ShutdownHookConfiguration.checkpointH2(url, "sa", "pw"));
		}
		assertTrue(Files.size(dir.resolve("meta.mv.db")) > 0);
		try (Connection conn = DriverManager.getConnection(url, "sa", "pw"); Statement st = conn.createStatement();
				ResultSet rs = st.executeQuery("select name from t1 where id = 1")) {
			assertTrue(rs.next());
			assertEquals("a", rs.getString(1));
		}
	}

	@Test
	void otherDatabasesAndBadInputAreSkipped() {
		assertFalse(ShutdownHookConfiguration.checkpointH2(null, "sa", "pw"));
		assertFalse(ShutdownHookConfiguration.checkpointH2("jdbc:mysql://127.0.0.1:1/none", "sa", "pw"));
		// 접속하지 못해도 예외를 던지지 않는다(종료는 계속되어야 한다)
		assertFalse(ShutdownHookConfiguration.checkpointH2("jdbc:h2:file:/no/such/dir/x;IFEXISTS=TRUE", "sa", "pw"));
	}
}
