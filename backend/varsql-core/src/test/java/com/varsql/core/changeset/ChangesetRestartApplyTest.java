package com.varsql.core.changeset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.daracl.common.io.RESOURCE_TYPE;
import com.varsql.core.connection.beans.ConnectionInfo;

/**
 * 앱을 다시 시작할 때 changeset 이 어떻게 반영되는지 확인한다.
 * 시작할 때마다 Configuration 이 DatabaseChangeExecutor.changeApply() 를 한 번 부른다. 여기서는 그 호출을 "재시작" 으로 본다.
 */
class ChangesetRestartApplyTest {

	private static final String CHANGELOG = """
		<database><description>변경 이력</description><apply><sql description="log">
		CREATE TABLE VTDATABASE_CHANGELOG(ID VARCHAR(36) NOT NULL, TYPE VARCHAR(100) NOT NULL, VERSION VARCHAR(30) NOT NULL, HASH VARCHAR(255) NOT NULL
		, APPLIED_DT TIMESTAMP NOT NULL default current_timestamp, DESCRIPTION VARCHAR(1000), APPLY_SQL CLOB, REVERT_SQL CLOB, STATE VARCHAR(10), SQL_LOG CLOB
		, CONSTRAINT PK_VTDATABASE_CHANGELOG PRIMARY KEY (ID, TYPE, VERSION))
		</sql></apply><revert><sql description="r">select 1</sql></revert></database>
		""";

	@TempDir
	Path dir;

	private ConnectionInfo connectionInfo(String name) {
		return ConnectionInfo.builder().connid("00000").aliasName("meta").type("h2")
			.url("jdbc:h2:mem:" + name + ";DB_CLOSE_DELAY=-1").username("sa").password("").build();
	}

	private void write(String fileName, String sql) throws Exception {
		String xml = "<database><description>" + fileName + "</description><apply><sql description=\"t\">" + sql + "</sql></apply><revert><sql description=\"r\">select 1</sql></revert></database>";
		Files.writeString(dir.resolve(fileName), xml, StandardCharsets.UTF_8);
	}

	/** 앱 시작 한 번 */
	private void restart(ConnectionInfo connectionInfo) throws Exception {
		DatabaseChangeExecutor dce = new DatabaseChangeExecutor(connectionInfo, false, null, RESOURCE_TYPE.FILE.getPath(dir.toString().replace('\\', '/') + "/*.xml"));
		dce.changeApply();
	}

	private static int count(ConnectionInfo info, String sql) throws Exception {
		try (Connection conn = DriverManager.getConnection(info.getUrl(), "sa", ""); Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery(sql)) {
			rs.next();
			return rs.getInt(1);
		}
	}

	@Test
	void newFileIsAppliedOnNextStart() throws Exception {
		ConnectionInfo info = connectionInfo("cs_new");
		Files.writeString(dir.resolve("varsql_0.xml"), CHANGELOG, StandardCharsets.UTF_8);
		write("varsql_1.xml", "CREATE TABLE T1(A INT)");
		restart(info);

		// 새 파일(varsql_2.xml)이 생긴 뒤 다시 시작하면 그 파일만 실행한다
		write("varsql_2.xml", "ALTER TABLE T1 ADD B INT");
		restart(info);

		assertEquals(0, count(info, "select count(B) from T1"), "새 changeset 의 칼럼");
		assertEquals(3, count(info, "select count(*) from VTDATABASE_CHANGELOG where STATE = 'success'"));
	}

	@Test
	void editedFileIsNotAppliedAgain() throws Exception {
		ConnectionInfo info = connectionInfo("cs_edit");
		Files.writeString(dir.resolve("varsql_0.xml"), CHANGELOG, StandardCharsets.UTF_8);
		write("varsql_1.xml", "CREATE TABLE T1(A INT)");
		restart(info);

		// 이미 적용한 파일의 내용을 고쳐도 다시 실행하지 않는다(이력은 파일 이름으로 구분한다)
		write("varsql_1.xml", "CREATE TABLE T1(A INT, B INT)");
		restart(info);

		assertThrows(Exception.class, () -> count(info, "select count(B) from T1"), "고친 내용은 반영되지 않는다");
		assertEquals(2, count(info, "select count(*) from VTDATABASE_CHANGELOG"));
	}

	@Test
	void failedFileBehaviour() throws Exception {
		ConnectionInfo info = connectionInfo("cs_fail");
		Files.writeString(dir.resolve("varsql_0.xml"), CHANGELOG, StandardCharsets.UTF_8);
		write("varsql_1.xml", "CREATE TABLE T1(A INT)");
		restart(info);

		write("varsql_2.xml", "ALTER TABLE NO_TABLE ADD B INT");
		Exception first = null;
		try {
			restart(info);
		} catch (Exception e) {
			first = e;
		}
		System.out.println("[changeset] 실패한 시작 : " + (first == null ? "예외 없음" : first.getMessage()));
		System.out.println("[changeset] 실패 이력 수 : " + count(info, "select count(*) from VTDATABASE_CHANGELOG where STATE = 'fail'"));

		// 파일을 바르게 고친 뒤 다시 시작
		write("varsql_2.xml", "ALTER TABLE T1 ADD B INT");
		Exception second = null;
		try {
			restart(info);
		} catch (Exception e) {
			second = e;
		}
		boolean applied;
		try {
			count(info, "select count(B) from T1");
			applied = true;
		} catch (Exception e) {
			applied = false;
		}
		System.out.println("[changeset] 고친 뒤 시작 : " + (second == null ? "예외 없음" : second.getMessage()) + " / 고친 내용 반영 : " + applied);
	}
}
