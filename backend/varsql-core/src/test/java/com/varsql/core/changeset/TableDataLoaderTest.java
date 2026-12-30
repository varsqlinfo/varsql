package com.varsql.core.changeset;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Arrays;
import java.util.Comparator;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.daracl.common.io.RESOURCE_TYPE;
import com.daracl.common.io.Resource;
import com.varsql.core.changeset.TableDataLoader.LoadResult;
import com.varsql.core.changeset.TableDataLoader.TableData;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.connection.beans.ConnectionInfo;

/**
 * 기본 데이터(config/db/data/table/*.json) 적재 테스트. 메모리 H2 에 실제 changeset 과 데이터를 넣는다.
 */
class TableDataLoaderTest {

	private static final String DATA_PATH = RESOURCE_TYPE.CLASSPATH.getPath("config/db/data/table/*.json");

	private ConnectionInfo newDb() {
		return ConnectionInfo.builder()
			.connid("test")
			.aliasName("test")
			.type("h2")
			.url("jdbc:h2:mem:tabledata_" + UUID.randomUUID().toString().replace("-", "") + ";DB_CLOSE_DELAY=-1")
			.username("sa")
			.password("")
			.build();
	}

	private int count(ConnectionInfo info, String sql) throws SQLException {
		try (Connection conn = DriverManager.getConnection(info.getUrl(), info.getUsername(), info.getPassword());
				Statement stmt = conn.createStatement();
				ResultSet rs = stmt.executeQuery(sql)) {
			rs.next();
			return rs.getInt(1);
		}
	}

	private void execute(ConnectionInfo info, String sql) throws SQLException {
		try (Connection conn = DriverManager.getConnection(info.getUrl(), info.getUsername(), info.getPassword());
				Statement stmt = conn.createStatement()) {
			stmt.execute(sql);
		}
	}

	private Resource[] dataFiles() throws IOException {
		Resource[] files = ResourceUtils.getResources(DATA_PATH).clone();
		Arrays.sort(files, Comparator.comparing(Resource::getFileName));
		return files;
	}

	@Test
	void 설치할_때_ai_기본_데이터를_넣는다() throws Exception {
		ConnectionInfo info = newDb();

		new DatabaseChangeExecutor(info, false).changeApply();

		assertEquals(8, count(info, "select count(*) from VTAI_PROVIDER"));
		assertEquals(21, count(info, "select count(*) from VTAI_MODEL"));
		// AI 프롬프트 : 종류마다 하나, 버전 1 이 게시되어 있다
		assertEquals(6, count(info, "select count(*) from VTAI_PROMPT where USE_YN = 'Y' and CURRENT_VERSION = 1 and PUBLISHED_VERSION = 1"));
		assertEquals(6, count(info, "select count(*) from VTAI_PROMPT_VERSION v join VTAI_PROMPT p on p.PROMPT_ID = v.PROMPT_ID and p.PUBLISHED_VERSION = v.VERSION where v.PUBLISHED_DT is not null and LENGTH(v.PROMPT_CONFIG) > 100"));
		// 모든 모델이 있는 provider 를 가리킨다
		assertEquals(0, count(info, "select count(*) from VTAI_MODEL m where not exists (select 1 from VTAI_PROVIDER p where p.PROVIDER_ID = m.PROVIDER_ID)"));
		// api key 는 넣지 않는다
		assertEquals(0, count(info, "select count(*) from VTAI_PROVIDER where API_KEY is not null"));
		// 날짜(epoch 밀리초)를 날짜로 넣는다
		assertEquals(8, count(info, "select count(*) from VTAI_PROVIDER where REG_DT > TIMESTAMP '2020-01-01 00:00:00'"));
		assertEquals(10, count(info, "select count(*) from VTDATABASE_CHANGELOG where TYPE = 'data' and STATE = 'success'"));
		// 공통코드 기본 데이터 : 게시글 카테고리(codeKey articleCatg)와 그 하위 코드
		assertEquals(1, count(info, "select count(*) from VTCODE where GRP_CODE_ID = 'ROOT' and CODE_KEY = 'articleCatg' and USE_YN = 'Y' and SYSTEM_YN = 'Y'"));
		assertEquals(4, count(info, "select count(*) from VTCODE where GRP_CODE_ID = 'articleCatg' and SORT_ORDER between 1 and 4"));
		// 코드 생성 템플릿 : 기본 템플릿이 공통(SYSTEM) 범위로 들어간다
		assertEquals(3, count(info, "select count(*) from VTCODE_TEMPLATE_GROUP where SCOPE_TYPE = 'SYSTEM' and VCONNID is null and VIEWID is null"));
		assertEquals(12, count(info, "select count(*) from VTCODE_TEMPLATE t join VTCODE_TEMPLATE_GROUP g on g.GROUP_ID = t.GROUP_ID where LENGTH(t.TEMPLATE_CONT) > 10"));
		// 로그인 추가 인증(OTP) 메일의 기본 내용 템플릿 : 본문에 코드 변수가 있어야 메일에 쓰인다
		assertEquals(1, count(info, "select count(*) from VTCONTENT_TEMPLATE where TEMPLATE_ID = 'otpEmailSend' and TEMPLATE_TYPE = 'TEXT' and USE_YN = 'Y' and TEMPLATE_CONT like '%${otpCode}%' and TEMPLATE_CONT like '%${expiresMinutes}%'"));
		// DB 종류 / 드라이버 종류도 기본 데이터로 들어간다
		assertEquals(17, count(info, "select count(*) from VTDBTYPE"));
		assertEquals(19, count(info, "select count(*) from VTDBTYPE_DRIVER_TYPE"));
	}

	@Test
	void 설치에서_건너뛴_기본_데이터는_다시_시작해도_넣지_않는다() throws Exception {
		ConnectionInfo info = newDb();

		DatabaseChangeExecutor install = new DatabaseChangeExecutor(info, false);
		install.setTableDataSkip(true);
		install.changeApply();

		assertEquals(0, count(info, "select count(*) from VTAI_PROVIDER"));
		assertEquals(4, count(info, "select count(*) from VTDATABASE_CHANGELOG where TYPE = 'data' and STATE = 'skip'"));
		// 건너뛰는 것은 AI 기본 데이터(VTAI_*)뿐이다. DB 종류 / 드라이버 종류는 항상 넣는다
		assertEquals(17, count(info, "select count(*) from VTDBTYPE"));
		assertEquals(19, count(info, "select count(*) from VTDBTYPE_DRIVER_TYPE"));

		// 설치 후 서버 시작(건너뛰기 설정 없음)
		new DatabaseChangeExecutor(info, false).changeApply();

		assertEquals(0, count(info, "select count(*) from VTAI_PROVIDER"));
		assertEquals(0, count(info, "select count(*) from VTAI_MODEL"));
		assertEquals(10, count(info, "select count(*) from VTDATABASE_CHANGELOG where TYPE = 'data'"));
	}

	@Test
	void 다시_시작해도_지운_데이터를_되살리지_않는다() throws Exception {
		ConnectionInfo info = newDb();
		new DatabaseChangeExecutor(info, false).changeApply();

		execute(info, "delete from VTAI_MODEL where PROVIDER_ID = 'aiProviderXai'");
		execute(info, "delete from VTAI_PROVIDER where PROVIDER_ID = 'aiProviderXai'");
		int models = count(info, "select count(*) from VTAI_MODEL");

		new DatabaseChangeExecutor(info, false).changeApply();

		assertEquals(7, count(info, "select count(*) from VTAI_PROVIDER"));
		assertEquals(models, count(info, "select count(*) from VTAI_MODEL"));
		assertEquals(10, count(info, "select count(*) from VTDATABASE_CHANGELOG where TYPE = 'data'"));
	}

	@Test
	void 이미_있는_행은_건너뛴다() throws Exception {
		ConnectionInfo info = newDb();
		DatabaseChangeExecutor executor = new DatabaseChangeExecutor(info, false);
		// 테이블만 만든다
		executor.setDataResourcePath(null);
		executor.changeApply();
		assertEquals(0, count(info, "select count(*) from VTAI_PROVIDER"));

		execute(info, "insert into VTAI_PROVIDER (PROVIDER_ID, PROVIDER_CODE, PROVIDER_NAME, ENABLED_YN) values ('aiProviderOpenai', 'my-openai', 'my', 'N')");

		TableDataLoader loader = new TableDataLoader();
		Resource providerFile = Arrays.stream(dataFiles()).filter((file) -> file.getFileName().equals("VTAI_PROVIDER.json")).findFirst().orElseThrow();
		TableData data = loader.read(providerFile);
		assertEquals("VTAI_PROVIDER", data.getTableName());
		assertEquals(8, data.size());

		try (Connection conn = DriverManager.getConnection(info.getUrl(), info.getUsername(), info.getPassword())) {
			LoadResult first = loader.load(conn, data);
			assertEquals(7, first.getInserted());
			assertEquals(1, first.getSkipped());

			LoadResult second = loader.load(conn, data);
			assertEquals(0, second.getInserted());
			assertEquals(8, second.getSkipped());
		}

		// 있던 행은 바꾸지 않는다
		assertEquals(1, count(info, "select count(*) from VTAI_PROVIDER where PROVIDER_ID = 'aiProviderOpenai' and PROVIDER_CODE = 'my-openai'"));
	}

	@Test
	void 실패한_파일은_되돌리고_시작을_막지_않는다() throws Exception {
		ConnectionInfo info = newDb();
		DatabaseChangeExecutor executor = new DatabaseChangeExecutor(info, false);
		executor.setDataResourcePath(null);
		executor.changeApply();
		// 코드가 같은 다른 provider 가 있으면 unique 제약으로 실패한다
		execute(info, "insert into VTAI_PROVIDER (PROVIDER_ID, PROVIDER_CODE, PROVIDER_NAME, ENABLED_YN) values ('mine', 'xai', 'my', 'Y')");

		new DatabaseChangeExecutor(info, false).changeApply();

		assertEquals(1, count(info, "select count(*) from VTAI_PROVIDER"));
		assertEquals(21, count(info, "select count(*) from VTAI_MODEL"));
		// 실패한 파일은 이력에 남기지 않아 다음에 다시 시도한다
		assertEquals(9, count(info, "select count(*) from VTDATABASE_CHANGELOG where TYPE = 'data'"));

		execute(info, "delete from VTAI_PROVIDER where PROVIDER_ID = 'mine'");
		new DatabaseChangeExecutor(info, false).changeApply();
		assertEquals(8, count(info, "select count(*) from VTAI_PROVIDER"));
	}

	@Test
	void 형식이_틀린_파일은_읽지_않는다() {
		TableDataLoader loader = new TableDataLoader();
		assertThrows(IOException.class, () -> loader.read(json("{\"metadata\":{\"exportInfo\":{\"tableName\":\"A; drop table B\",\"columns\":[{\"name\":\"ID\",\"alias\":\"A\"}]}},\"items\":[]}")));
		assertThrows(IOException.class, () -> loader.read(json("{\"metadata\":{\"exportInfo\":{\"tableName\":\"T\",\"columns\":[{\"name\":\"ID\",\"alias\":\"A\"}]}},\"items\":[{\"Z\":1}]}")));
		assertThrows(IOException.class, () -> loader.read(json("{\"metadata\":{\"exportInfo\":{\"tableName\":\"T\",\"columns\":[]}},\"items\":[]}")));
	}

	private Resource json(String text) throws IOException {
		java.nio.file.Path file = java.nio.file.Files.createTempFile("tabledata", ".json");
		file.toFile().deleteOnExit();
		java.nio.file.Files.writeString(file, text);
		return ResourceUtils.getResource(file.toString());
	}
}
