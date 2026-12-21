package com.varsql.core.db.mybatis;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.Environment;
import org.apache.ibatis.session.Configuration;
import org.apache.ibatis.session.SqlSession;
import org.apache.ibatis.session.SqlSessionFactory;
import org.apache.ibatis.session.SqlSessionFactoryBuilder;
import org.apache.ibatis.transaction.jdbc.JdbcTransactionFactory;
import org.apache.ibatis.type.JdbcType;
import org.h2.api.Trigger;
import org.h2.jdbcx.JdbcDataSource;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import com.daracl.common.app.beans.DataMap;
import com.varsql.core.db.mybatis.handler.resultset.TableInfoHandler;
import com.varsql.db.ext.h2.H2DataTypeFactory;
import com.varsql.core.db.util.DbMetaUtils;
import com.varsql.core.db.valueobject.CommentInfo;
import com.varsql.core.db.valueobject.ConstraintInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ObjectInfo;
import com.varsql.core.db.valueobject.SequenceInfo;
import com.varsql.core.db.valueobject.TableInfo;
import com.varsql.core.db.valueobject.TriggerInfo;

/**
 * db/ext 메타 mapper 검사.
 * - 모든 mapper XML 을 MyBatis 로 읽어 문법 오류가 없는지 본다(SQLManager 는 읽기 실패를 로그만 남긴다).
 * - h2Mapper.xml 은 H2(2.5.x) 메모리 DB 에 실제 객체를 만들고 문장마다 실행해 결과를 확인한다.
 */
class MetaMapperTest {

	private static final String SCHEMA = "META_T";
	private static final String OTHER_SCHEMA = "META_O";

	private static JdbcDataSource dataSource;
	private static Connection keepAlive;
	private static SqlSessionFactory factory;

	/** H2 트리거(내용 없음) */
	public static class NoopTrigger implements Trigger {
		@Override
		public void fire(Connection conn, Object[] oldRow, Object[] newRow) {
		}
	}

	/** H2 함수 alias 대상 */
	public static int addOne(int value) {
		return value + 1;
	}

	private static Configuration configuration(Environment environment) {
		Configuration configuration = new Configuration(environment);
		configuration.setCallSettersOnNulls(true);
		configuration.setJdbcTypeForNull(JdbcType.NULL);
		for (Class<?> type : new Class<?>[] { DatabaseParamInfo.class, TableInfo.class, com.varsql.core.db.valueobject.ColumnInfo.class, TriggerInfo.class, SequenceInfo.class, ObjectInfo.class, com.varsql.core.db.valueobject.ObjectColumnInfo.class, ConstraintInfo.class, CommentInfo.class }) {
			configuration.getTypeAliasRegistry().registerAlias(type);
		}
		configuration.getTypeAliasRegistry().registerAlias("dataMap", DataMap.class);
		return configuration;
	}

	private static void parse(Configuration configuration, Resource resource) throws Exception {
		try (InputStream in = resource.getInputStream()) {
			new XMLMapperBuilder(in, configuration, resource.getFilename(), configuration.getSqlFragments()).parse();
		}
	}

	@BeforeAll
	static void setUp() throws Exception {
		dataSource = new JdbcDataSource();
		dataSource.setURL("jdbc:h2:mem:meta_mapper_test;DB_CLOSE_DELAY=-1");
		dataSource.setUser("sa");
		dataSource.setPassword("");
		keepAlive = dataSource.getConnection();

		try (Statement stmt = keepAlive.createStatement()) {
			for (String schema : new String[] { SCHEMA, OTHER_SCHEMA }) {
				stmt.execute("CREATE SCHEMA " + schema);
				// 두 스키마에 같은 이름의 표: 스키마 조건이 빠진 join 이면 컬럼이 두 번 나온다
				stmt.execute("CREATE TABLE " + schema + ".EMP (ID INT PRIMARY KEY, NAME VARCHAR(50) NOT NULL, PRICE DECIMAL(10,2) DEFAULT 0, MEMO CLOB)");
			}
			stmt.execute("COMMENT ON TABLE " + SCHEMA + ".EMP IS '사원'");
			stmt.execute("COMMENT ON COLUMN " + SCHEMA + ".EMP.NAME IS '이름'");
			stmt.execute("CREATE TABLE " + SCHEMA + ".\"O'NEIL\" (ID INT, CODE CHAR(3))");
			stmt.execute("CREATE INDEX IDX_EMP_NAME ON " + SCHEMA + ".EMP (NAME DESC, PRICE)");
			stmt.execute("CREATE INDEX IDX_EMP_NAME ON " + OTHER_SCHEMA + ".EMP (NAME)");
			stmt.execute("CREATE UNIQUE INDEX UQ_ONEIL ON " + SCHEMA + ".\"O'NEIL\" (ID)");
			stmt.execute("CREATE VIEW " + SCHEMA + ".V_EMP AS SELECT ID, NAME FROM " + SCHEMA + ".EMP");
			stmt.execute("CREATE SEQUENCE " + SCHEMA + ".SEQ_EMP START WITH 10 INCREMENT BY 2 MINVALUE 1 MAXVALUE 1000 CACHE 5");
			stmt.execute("CREATE TRIGGER " + SCHEMA + ".TRG_EMP BEFORE INSERT ON " + SCHEMA + ".EMP FOR EACH ROW CALL \"" + NoopTrigger.class.getName() + "\"");
			stmt.execute("CREATE ALIAS " + SCHEMA + ".ADD_ONE FOR \"" + MetaMapperTest.class.getName() + ".addOne\"");
		}

		Environment environment = new Environment("meta-test", new JdbcTransactionFactory(), dataSource);
		Configuration configuration = configuration(environment);
		parse(configuration, new PathMatchingResourcePatternResolver().getResource("classpath:db/ext/h2Mapper.xml"));
		factory = new SqlSessionFactoryBuilder().build(configuration);
	}

	@AfterAll
	static void tearDown() throws Exception {
		if (keepAlive != null) keepAlive.close();
	}

	private static DatabaseParamInfo param() {
		DatabaseParamInfo param = new DatabaseParamInfo();
		param.setBaseSchema(SCHEMA);
		param.setSchema(SCHEMA);
		param.setDbType("h2");
		return param;
	}

	private static DatabaseParamInfo param(String... names) {
		DatabaseParamInfo param = param();
		param.addCustom("objectNameList", DbMetaUtils.nameChunks(names));
		return param;
	}

	@Test
	void allMapperFilesParse() throws Exception {
		Resource[] resources = new PathMatchingResourcePatternResolver().getResources("classpath:db/ext/*.xml");
		assertTrue(resources.length >= 12, "mapper 파일 수");
		List<String> failed = new ArrayList<>();
		for (Resource resource : resources) {
			try {
				parse(configuration(new Environment("parse", new JdbcTransactionFactory(), dataSource)), resource);
			} catch (Exception e) {
				failed.add(resource.getFilename() + " : " + e.getMessage());
			}
		}
		assertTrue(failed.isEmpty(), String.join("\n", failed));
	}

	@Test
	void nameChunksSplitsByThousand() {
		String[] names = new String[2001];
		for (int i = 0; i < names.length; i++) names[i] = "T" + i;
		List<List<String>> chunks = DbMetaUtils.nameChunks(names);
		assertEquals(3, chunks.size());
		assertEquals(1000, chunks.get(0).size());
		assertEquals(1, chunks.get(2).size());
		assertTrue(DbMetaUtils.nameChunks((String[]) null).isEmpty());
	}

	@Test
	void quotedIdentifierEscapesBacktick() {
		DatabaseParamInfo param = param();
		param.setObjectName("a`b");
		assertEquals("`a``b`", param.getQuotedObjectName());
	}

	@Test
	void tables() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<TableInfo> tables = session.selectList("tableList", param());
			assertEquals(List.of("EMP", "O'NEIL"), tables.stream().map(TableInfo::getName).collect(Collectors.toList()));
			assertEquals("사원", tables.get(0).getRemarks());

			// 작은따옴표가 든 이름도 바인딩으로 찾는다
			List<TableInfo> one = session.selectList("tableList", param("O'NEIL"));
			assertEquals(1, one.size());

			// 다른 스키마의 같은 이름 표 컬럼이 섞이지 않는다
			TableInfoHandler handler = new TableInfoHandler(new H2DataTypeFactory(), session.selectList("tableList", param("EMP")));
			DatabaseParamInfo meta = param();
			meta.addCustom("objectNameList", handler.getTableNameList());
			session.select("tableMetadata", meta, handler);
			TableInfo emp = handler.getTableInfoList().get(0);
			assertEquals(List.of("ID", "NAME", "PRICE", "MEMO"), emp.getColList().stream().map(c -> c.getName()).collect(Collectors.toList()));
			assertEquals("PK", emp.getColList().get(0).getConstraints());
			assertEquals("", emp.getColList().get(1).getConstraints());
			assertEquals("N", emp.getColList().get(1).getNullable());
			assertEquals("이름", emp.getColList().get(1).getComment());
			assertEquals("50", String.valueOf(emp.getColList().get(1).getLength()));
		}
	}

	@Test
	void views() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<TableInfo> views = session.selectList("viewList", param());
			assertEquals(List.of("V_EMP"), views.stream().map(TableInfo::getName).collect(Collectors.toList()));
			TableInfoHandler handler = new TableInfoHandler(new H2DataTypeFactory(), views);
			session.select("viewMetadata", param(), handler);
			assertEquals(List.of("ID", "NAME"), handler.getTableInfoList().get(0).getColList().stream().map(c -> c.getName()).collect(Collectors.toList()));

			DatabaseParamInfo script = param();
			script.setObjectName("V_EMP");
			List<String> source = session.selectList("viewScript", script);
			assertTrue(source.get(0).toUpperCase().contains("SELECT"));
		}
	}

	@Test
	void indexes() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<ObjectInfo> list = session.selectList("indexList", param());
			assertEquals(List.of("IDX_EMP_NAME", "UQ_ONEIL"), list.stream().map(ObjectInfo::getName).collect(Collectors.toList()));

			List<DataMap> rows = session.selectList("indexMetadata", param("IDX_EMP_NAME"));
			// 다른 스키마의 같은 이름 인덱스는 빼고, 이 인덱스의 두 컬럼만
			assertEquals(2, rows.size(), rows.toString());
			assertEquals("NAME", rows.get(0).getString("COLUMN_NAME"));
			assertEquals("DESC", rows.get(0).getString("ASC_OR_DESC"));

			DatabaseParamInfo script = param();
			script.setObjectName("IDX_EMP_NAME");
			List<Map<String, Object>> scriptRows = session.selectList("indexScript", script);
			assertEquals(2, scriptRows.size(), scriptRows.toString());
			assertEquals("", String.valueOf(scriptRows.get(0).get("type")));

			// unique 인덱스는 DDL 템플릿이 unique 를 붙이도록 type UQ
			script.setObjectName("UQ_ONEIL");
			List<Map<String, Object>> unique = session.selectList("indexScript", script);
			assertEquals("UQ", String.valueOf(unique.get(0).get("type")));
		}
	}

	@Test
	void triggers() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<ObjectInfo> list = session.selectList("triggerList", param());
			assertEquals(List.of("TRG_EMP"), list.stream().map(ObjectInfo::getName).collect(Collectors.toList()));

			List<TriggerInfo> meta = session.selectList("triggerMetadata", param("TRG_EMP"));
			assertEquals(1, meta.size());
			TriggerInfo trigger = meta.get(0);
			assertEquals("TRG_EMP", trigger.getName());
			assertEquals("EMP", trigger.getTblName());
			assertEquals("INSERT", trigger.getEventType());
			assertEquals("BEFORE", trigger.getTiming());

			// 트리거 DDL(공통 getTriggers → triggerScript): 이벤트가 여럿인 트리거를 지우고 스크립트로 다시 만든다
			try (Statement stmt = keepAlive.createStatement()) {
				stmt.execute("CREATE TRIGGER " + SCHEMA + ".TRG_EMP_MULTI AFTER INSERT, UPDATE ON " + SCHEMA + ".EMP FOR EACH ROW NOWAIT CALL \"" + NoopTrigger.class.getName() + "\"");
			}
			DatabaseParamInfo script = param();
			script.setObjectName("TRG_EMP_MULTI");
			List<String> source = session.selectList("triggerScript", script);
			assertEquals(1, source.size(), source.toString());
			String ddl = source.get(0);
			assertTrue(ddl.contains("AFTER INSERT, UPDATE ON \"" + SCHEMA + "\".\"EMP\" FOR EACH ROW NOWAIT CALL"), ddl);
			try (Statement stmt = keepAlive.createStatement()) {
				stmt.execute("DROP TRIGGER " + SCHEMA + ".TRG_EMP_MULTI");
				stmt.execute(ddl.substring(0, ddl.length() - 1));
				stmt.execute("DROP TRIGGER " + SCHEMA + ".TRG_EMP_MULTI");
			}
		}
	}

	@Test
	void sequences() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<ObjectInfo> list = session.selectList("sequenceList", param());
			assertEquals(List.of("SEQ_EMP"), list.stream().map(ObjectInfo::getName).collect(Collectors.toList()));

			List<SequenceInfo> meta = session.selectList("sequenceMetadata", param("SEQ_EMP"));
			assertEquals(1, meta.size());
			SequenceInfo seq = meta.get(0);
			assertEquals("SEQ_EMP", seq.getName());
			assertEquals("2", seq.getIncrementBy());
			assertEquals("1", seq.getMinValue());
			assertEquals("1000", seq.getMaxValue());
			assertEquals("5", seq.getCacheSize());

			DatabaseParamInfo script = param();
			script.setObjectName("SEQ_EMP");
			Map<String, Object> row = session.selectOne("sequenceScript", script);
			assertNotNull(row);
			assertEquals("SEQ_EMP", String.valueOf(row.get("objectName")));
		}
	}

	@Test
	void functions() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<ObjectInfo> list = session.selectList("functionList", param());
			assertEquals(List.of("ADD_ONE"), list.stream().map(ObjectInfo::getName).collect(Collectors.toList()));

			DatabaseParamInfo meta = param("ADD_ONE");
			meta.setObjectType("function");
			List<ObjectInfo> args = session.selectList("objectMetadataList", meta);
			assertEquals(1, args.size());
			assertFalse(args.get(0).getColList().isEmpty(), "함수 인자");

			DatabaseParamInfo script = param();
			script.setObjectName("ADD_ONE");
			List<String> source = session.selectList("functionScript", script);
			assertEquals(1, source.size());
		}
	}

	@Test
	void systemView() throws Exception {
		try (SqlSession session = factory.openSession()) {
			List<Map<String, Object>> rows = session.selectList("dbSystemView", param());
			assertFalse(rows.isEmpty());
		}
	}

	/** H2 INFORMATION_SCHEMA 컬럼 확인용(실패 시 메시지) */
	static String columns(String table) throws Exception {
		try (Statement stmt = keepAlive.createStatement(); ResultSet rs = stmt.executeQuery("SELECT * FROM INFORMATION_SCHEMA." + table + " WHERE 1=0")) {
			List<String> names = new ArrayList<>();
			for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) names.add(rs.getMetaData().getColumnName(i));
			return String.join(",", names);
		}
	}
}
