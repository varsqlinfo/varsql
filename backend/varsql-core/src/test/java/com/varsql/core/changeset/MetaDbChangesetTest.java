package com.varsql.core.changeset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.daracl.common.io.RESOURCE_TYPE;
import com.daracl.common.io.Resource;
import com.varsql.core.changeset.beans.ChangeSetInfo;
import com.varsql.core.changeset.beans.ChangeSql;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.connection.beans.ConnectionInfo;

/**
 * 내부 db 종류별 changeset(config/db/changeset/{type}) 확인.
 * 실제 db 가 없으므로 H2 의 호환 모드에서 실행해 문장 구조와 실행기 동작(이력 기록, 두 번째 실행에서 건너뛰기)을 본다.
 * 호환 모드가 받아 주는 문법과 실제 db 의 문법은 다를 수 있다.
 */
class MetaDbChangesetTest {

	private static final String[] TYPES = { "h2", "mysql", "mariadb", "oracle", "sqlserver", "postgresql", "cubrid" };

	@Test
	void everyTypeHasTheSameChangesetFiles() throws Exception {
		int expected = ResourceUtils.getResources(RESOURCE_TYPE.CLASSPATH.getPath("config/db/changeset/h2/*.xml")).length;
		assertTrue(expected >= 10);

		ChangeLogParser parser = new ChangeLogParser();
		for (String type : TYPES) {
			Resource[] files = ResourceUtils.getResources(RESOURCE_TYPE.CLASSPATH.getPath("config/db/changeset/" + type + "/*.xml"));
			assertEquals(expected, files.length, type + " changeset 파일 수");

			for (Resource file : files) {
				ChangeSetInfo info = parser.getChangeSetInfo(file, "varsql", 0, "hash");
				assertFalse(info.getApplySqls().isEmpty(), type + "/" + file.getFileName() + " apply sql");
				if (!"h2".equals(type)) {
					for (ChangeSql sql : info.getApplySqls()) {
						// h2 밖의 db 는 한 번에 한 문장만 실행한다
						assertEquals("~", sql.getDelimiter(), type + "/" + file.getFileName() + " delimiter");
						assertFalse(sql.getSql().contains(";\n"), type + "/" + file.getFileName() + " 에 ; 로 끝나는 문장");
					}
				}
			}
		}
	}

	@ParameterizedTest
	@CsvSource({
		"mysql, MySQL, ''",
		"mariadb, MariaDB, ''",
		"oracle, Oracle, ''",
		"sqlserver, MSSQLServer, ''",
		// PostgreSQL 은 감싸지 않은 이름을 소문자로 바꾼다. 변경 이력의 컬럼 이름도 소문자로 온다
		"postgresql, PostgreSQL, ;DATABASE_TO_LOWER=TRUE",
	})
	void changesetRunsInCompatibilityMode(String type, String mode, String option) throws Exception {
		String url = "jdbc:h2:mem:meta_" + type + ";MODE=" + mode + option + ";DB_CLOSE_DELAY=-1";
		ConnectionInfo connectionInfo = ConnectionInfo.builder().connid("00000").aliasName("meta").type("h2").url(url).username("sa").password("").build();
		String resourcePath = RESOURCE_TYPE.CLASSPATH.getPath("config/db/changeset/" + type + "/*.xml");

		// DB 종류 / 드라이버 종류는 changeset 이 아니라 기본 데이터(config/db/data/table/VTDBTYPE*.json)로 넣는다
		String dataPath = RESOURCE_TYPE.CLASSPATH.getPath("config/db/data/table/VTDBTYPE*.json");
		DatabaseChangeExecutor first = new DatabaseChangeExecutor(connectionInfo, false, null, resourcePath);
		first.setDataResourcePath(dataPath);
		first.changeApply();

		try (Connection conn = DriverManager.getConnection(url, "sa", ""); Statement stmt = conn.createStatement()) {
			assertEquals(13, count(stmt, "select count(*) from VTDATABASE_CHANGELOG where STATE = 'success'"), type + " 적용 이력");
			assertEquals(1, count(stmt, "select count(*) from VTUSER"), type + " 기본 사용자");
			assertEquals(17, count(stmt, "select count(*) from VTDBTYPE"), type + " db 종류");
			assertEquals(19, count(stmt, "select count(*) from VTDBTYPE_DRIVER_TYPE"), type + " 드라이버 종류");
			assertEquals(1, count(stmt, "select count(*) from VTDBTYPE_DRIVER_TYPE where DRIVER_ID = '016' and DRIVER_DESC = 'ojdbc 11 이상' and DEFAULT_PORT = 1521"), type + " 한글 설명과 숫자 값");
			// 기본 데이터 : sqlite, firebird, clickhouse, altibase 종류와 드라이버
			assertEquals(4, count(stmt, "select count(*) from VTDBTYPE where name in ('sqlite', 'firebird', 'clickhouse', 'altibase')"), type + " sqlite, firebird, clickhouse, altibase 종류");
			assertEquals(4, count(stmt, "select count(*) from VTDBTYPE_DRIVER_TYPE where DBTYPE in ('sqlite', 'firebird', 'clickhouse', 'altibase')"), type + " 새 DB 드라이버 종류");
			// 기본 데이터 : derby, hsqldb 종류 + Derby 드라이버 클래스
			assertEquals(2, count(stmt, "select count(*) from VTDBTYPE where name in ('derby', 'hsqldb')"), type + " derby, hsqldb 종류");
			assertEquals(1, count(stmt, "select count(*) from VTDBTYPE_DRIVER_TYPE where DBDRIVER = 'org.apache.derby.client.ClientAutoloadedDriver' and URL_FORMAT like 'jdbc:derby%'"), type + " derby 드라이버");
			assertEquals(0, count(stmt, "select count(*) from VTERD_HISTORY"), type + " erd 이력 테이블");
			assertEquals(0, count(stmt, "select count(*) from VTAI_PROMPT_VERSION"), type + " ai 프롬프트 버전 테이블");
			assertEquals(0, count(stmt, "select count(*) from VTQTZ_TRIGGERS"), type + " quartz 테이블");
			assertEquals(0, count(stmt, "select count(*) from VTCODE_TEMPLATE_GROUP g left join VTCODE_TEMPLATE t on t.GROUP_ID = g.GROUP_ID"), type + " 코드 생성 템플릿 테이블");
			// OTP 테이블. 기본 메일 템플릿은 기본 데이터(VTCONTENT_TEMPLATE.json)로 넣는다
			assertEquals(0, count(stmt, "select count(*) from VTUSER_OTP_POLICY"), type + " otp 정책 테이블");
			assertEquals(0, count(stmt, "select count(*) from VTCONTENT_TEMPLATE"), type + " 내용 템플릿 테이블");
			// 공통코드 테이블(varsql_13.xml). 기본 데이터(VTCODE.json)는 여기서 넣지 않는다
			assertEquals(0, count(stmt, "select count(*) from VTCODE where GRP_CODE_ID = 'ROOT' and USE_YN = 'Y' and SYSTEM_YN = 'N'"), type + " 공통코드 테이블");
		}

		// 다시 실행하면 이력을 보고 모두 건너뛴다(같은 테이블을 또 만들면 실패한다)
		DatabaseChangeExecutor second = new DatabaseChangeExecutor(connectionInfo, false, null, resourcePath);
		second.setDataResourcePath(dataPath);
		second.changeApply();

		try (Connection conn = DriverManager.getConnection(url, "sa", ""); Statement stmt = conn.createStatement()) {
			assertEquals(13, count(stmt, "select count(*) from VTDATABASE_CHANGELOG"), type + " 두 번째 실행 뒤 이력 수");
		}
	}

	private static int count(Statement stmt, String sql) throws Exception {
		try (ResultSet rs = stmt.executeQuery(sql)) {
			rs.next();
			return rs.getInt(1);
		}
	}
}
