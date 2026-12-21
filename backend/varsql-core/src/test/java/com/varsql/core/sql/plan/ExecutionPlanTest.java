package com.varsql.core.sql.plan;

import static org.junit.jupiter.api.Assertions.*;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.util.SQLParserUtils;
import com.varsql.db.ext.h2.H2ExecutionPlan;
import com.varsql.db.ext.mariadb.MariadbExecutionPlan;
import com.varsql.db.ext.mysql.MysqlExecutionPlan;
import com.varsql.db.ext.oracle.OracleExecutionPlan;
import com.varsql.db.ext.postgresql.PostgresqlExecutionPlan;
import com.varsql.db.ext.sqlserver.SqlserverExecutionPlan;
import com.varsql.db.ext.tibero.TiberoExecutionPlan;

/**
 * 실행계획. H2 는 메모리 DB 에 실제로 실행하고, 다른 DB 는 DB 가 주는 형태(표 / JSON / 글)를 트리로 바꾸는 부분을 확인한다.
 */
class ExecutionPlanTest {

	private Connection conn;

	@BeforeEach
	void setUp() throws Exception {
		conn = DriverManager.getConnection("jdbc:h2:mem:plan_" + UUID.randomUUID().toString().replace("-", "") + ";DB_CLOSE_DELAY=-1", "sa", "");
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("create table T1 (ID int primary key, NAME varchar(50))");
			stmt.execute("create table T2 (ID int primary key, T1_ID int, MEMO varchar(50))");
			stmt.execute("insert into T1 values (1, 'a'), (2, 'b'), (3, 'c')");
			stmt.execute("insert into T2 values (1, 1, 'x'), (2, 1, 'y')");
		}
		conn.setAutoCommit(false);
	}

	@AfterEach
	void tearDown() throws Exception {
		conn.close();
	}

	private static SqlSource source(String sql, Map<String, Object> params, DBVenderType dbType) {
		List<SqlSource> sources = SQLParserUtils.parseResponseResult(null, sql, params, dbType).getBody().getList();
		assertEquals(1, sources.size());
		return sources.get(0);
	}

	private static ExecutionPlan planOf(DBVenderType dbType) {
		return MetaControlFactory.getDbInstanceFactory(dbType).getExecutionPlan();
	}

	@Test
	void DB_종류마다_제공자가_등록된다() {
		assertInstanceOf(H2ExecutionPlan.class, planOf(DBVenderType.H2));
		assertInstanceOf(MysqlExecutionPlan.class, planOf(DBVenderType.MYSQL));
		assertInstanceOf(MariadbExecutionPlan.class, planOf(DBVenderType.MARIADB));
		assertInstanceOf(PostgresqlExecutionPlan.class, planOf(DBVenderType.POSTGRESQL));
		assertInstanceOf(OracleExecutionPlan.class, planOf(DBVenderType.ORACLE));
		assertInstanceOf(TiberoExecutionPlan.class, planOf(DBVenderType.TIBERO));
		assertInstanceOf(SqlserverExecutionPlan.class, planOf(DBVenderType.SQLSERVER));
		assertTrue(planOf(DBVenderType.SYBASE).isSupported());
		assertTrue(planOf(DBVenderType.CUBRID).isSupported());

		// 실제 실행 계획(ANALYZE)은 지원하는 DB 만
		assertTrue(planOf(DBVenderType.H2).isAnalyzeSupported());
		assertTrue(planOf(DBVenderType.MYSQL).isAnalyzeSupported());
		assertTrue(planOf(DBVenderType.MARIADB).isAnalyzeSupported());
		assertTrue(planOf(DBVenderType.POSTGRESQL).isAnalyzeSupported());
		assertFalse(planOf(DBVenderType.ORACLE).isAnalyzeSupported());
		assertFalse(planOf(DBVenderType.SQLSERVER).isAnalyzeSupported());

		// 구현이 없는 DB 는 지원하지 않음
		assertFalse(planOf(DBVenderType.OTHER).isSupported());
		assertFalse(planOf(DBVenderType.DB2).isSupported());
		assertThrows(SQLException.class, () -> planOf(DBVenderType.OTHER).explain(conn, source("select 1", Map.of(), DBVenderType.OTHER), false));
	}

	@Test
	void H2_예상_계획_테이블_전체_읽기와_인덱스() throws Exception {
		ExecutionPlanResult full = planOf(DBVenderType.H2).explain(conn, source("select * from T1 where NAME = 'a';", Map.of(), DBVenderType.H2), false);
		assertFalse(full.isAnalyze());
		assertEquals("select * from T1 where NAME = 'a'", full.getSql(), "끝의 ; 는 뺀다");
		assertTrue(full.getText().contains("tableScan"), full.getText());
		assertEquals(1, full.getNodes().size());
		assertEquals("TABLE SCAN", full.getNodes().get(0).getOperation());
		assertEquals("PUBLIC.T1", full.getNodes().get(0).getObject());
		assertTrue(full.getNodes().get(0).isFullScan());

		ExecutionPlanResult index = planOf(DBVenderType.H2).explain(conn, source("select * from T1 where ID = 1", Map.of(), DBVenderType.H2), false);
		assertEquals("INDEX", index.getNodes().get(0).getOperation());
		assertFalse(index.getNodes().get(0).isFullScan());
		assertTrue(index.getNodes().get(0).getObject().startsWith("PUBLIC.PRIMARY_KEY"), index.getNodes().get(0).getObject());
		assertEquals("ID = 1", index.getNodes().get(0).getDetail());
	}

	@Test
	void H2_파라미터_바인딩과_조인() throws Exception {
		Map<String, Object> params = new HashMap<>();
		params.put("id", "1");
		ExecutionPlanResult plan = planOf(DBVenderType.H2).explain(conn,
				source("select a.NAME, b.MEMO from T1 a join T2 b on b.T1_ID = a.ID where a.ID = #{id,jdbcType=INTEGER}", params, DBVenderType.H2), false);
		assertEquals(2, plan.getNodes().size(), plan.getText());
		assertTrue(plan.getSql().contains("?"), "바인딩 SQL 그대로 계획을 구한다 : " + plan.getSql());
	}

	@Test
	void H2_실제_실행_계획은_읽은_행_수를_준다() throws Exception {
		ExecutionPlanResult plan = planOf(DBVenderType.H2).explain(conn, source("select * from T1 where NAME <> 'zz'", Map.of(), DBVenderType.H2), true);
		assertTrue(plan.isAnalyze());
		assertTrue(plan.getText().contains("scanCount"), plan.getText());
		assertNotNull(plan.getNodes().get(0).getActualRows(), plan.getText());
		assertTrue(plan.getNodes().get(0).getActualRows() >= 3);
	}

	@Test
	void H2_계획을_구해도_데이터는_바뀌지_않는다() throws Exception {
		planOf(DBVenderType.H2).explain(conn, source("delete from T1 where ID = 1", Map.of(), DBVenderType.H2), false);
		conn.rollback();
		try (Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery("select count(*) from T1")) {
			rs.next();
			assertEquals(3, rs.getInt(1));
		}
		// 문법 오류는 DB 오류 그대로
		assertThrows(SQLException.class, () -> planOf(DBVenderType.H2).explain(conn, source("select * from NOT_EXISTS", Map.of(), DBVenderType.H2), false));
	}

	@Test
	void 계획_줄_수를_제한하고_시간_제한을_건다() throws Exception {
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("create table BIG (ID int) as select X from system_range(1, " + (AbstractExecutionPlan.MAX_ROWS + 100) + ")");
			try (ResultSet rs = stmt.executeQuery("select ID from BIG")) {
				assertEquals(AbstractExecutionPlan.MAX_ROWS, Probe.read(rs).rows.size(), "넘는 줄은 읽지 않는다");
			}
			Probe.timeout(stmt);
			assertEquals(AbstractExecutionPlan.TIMEOUT_SECONDS, stmt.getQueryTimeout());
		}
	}

	@Test
	void 세션_설정을_되돌리지_못하면_커넥션을_닫아_버린다() throws Exception {
		Connection other = DriverManager.getConnection("jdbc:h2:mem:plan_restore_" + UUID.randomUUID().toString().replace("-", ""), "sa", "");
		Probe probe = new Probe();
		// 되돌리기 성공 : 커넥션은 그대로 쓴다
		probe.restoreSession(other, "SET @A = 1");
		assertFalse(other.isClosed());
		// 되돌리기 실패 : 풀로 돌아가 다른 SQL 을 망가뜨리지 않게 닫는다
		probe.restoreSession(other, "THIS IS NOT SQL");
		assertTrue(other.isClosed());
	}

	/** DB 없이 변환 부분만 부르기 위한 통로(protected static 메서드) */
	private static class Probe extends AbstractExecutionPlan {
		@Override
		public ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) {
			return null;
		}

		static PlanTable table(List<String> columns, Object[]... rows) {
			PlanTable table = new PlanTable();
			table.columns.addAll(columns);
			for (Object[] values : rows) {
				Map<String, Object> row = new LinkedHashMap<>();
				for (int i = 0; i < columns.size(); i++) row.put(columns.get(i), values[i]);
				table.rows.add(row);
			}
			return table;
		}

		static PlanTable read(ResultSet rs) throws SQLException {
			return readTable(rs);
		}

		static void timeout(Statement stmt) {
			limit(stmt);
		}

		void restoreSession(Connection conn, String sql) {
			restore(conn, sql);
		}

		static List<ExecutionPlanNode> arrows(String text) {
			return arrowTree(text);
		}
	}

	@Test
	void MySQL_EXPLAIN_ANALYZE_글을_트리로() {
		List<ExecutionPlanNode> roots = Probe.arrows(String.join("\n",
				"-> Nested loop inner join  (cost=1.05 rows=2) (actual time=0.050..0.061 rows=2 loops=1)",
				"    -> Table scan on a  (cost=0.35 rows=3) (actual time=0.020..0.025 rows=3 loops=1)",
				"    -> Index lookup on b using IX_T1 (T1_ID=a.ID)  (cost=0.30 rows=1) (actual time=0.010..0.011 rows=1 loops=3)",
				""));
		assertEquals(1, roots.size());
		ExecutionPlanNode root = roots.get(0);
		assertEquals("Nested loop inner join", root.getOperation());
		assertEquals(1.05, root.getCost());
		assertEquals(2.0, root.getRows());
		assertEquals(2.0, root.getActualRows());
		assertEquals(0.061, root.getActualTime());
		assertEquals(2, root.getChildren().size());
		assertTrue(root.getChildren().get(0).isFullScan());
		assertFalse(root.getChildren().get(1).isFullScan());
		assertEquals("Index lookup on b using IX_T1 (T1_ID=a.ID)", root.getChildren().get(1).getOperation());
	}

	@Test
	void Oracle_PLAN_TABLE_과_SQLServer_SHOWPLAN_표를_트리로() throws Exception {
		// 같은 패키지가 아니어서 변환 메서드는 리플렉션으로 부른다
		AbstractExecutionPlan.PlanTable planTable = Probe.table(List.of("ID", "PARENT_ID", "OPERATION", "OPTIONS", "OBJECT_OWNER", "OBJECT_NAME", "COST", "CARDINALITY", "ACCESS_PREDICATES", "FILTER_PREDICATES"),
				new Object[] { 0, null, "SELECT STATEMENT", null, null, null, 5, 10, null, null },
				new Object[] { 1, 0, "HASH JOIN", null, null, null, 5, 10, "\"A\".\"ID\"=\"B\".\"T1_ID\"", null },
				new Object[] { 2, 1, "TABLE ACCESS", "FULL", "SCOTT", "T1", 2, 3, null, "\"A\".\"NAME\"='a'" },
				new Object[] { 3, 1, "INDEX", "RANGE SCAN", "SCOTT", "IX_T2", 1, 2, null, null });
		List<ExecutionPlanNode> oracle = invoke(OracleExecutionPlan.class, "planTableTree", planTable);
		assertEquals(1, oracle.size());
		assertEquals("SELECT STATEMENT", oracle.get(0).getOperation());
		ExecutionPlanNode join = oracle.get(0).getChildren().get(0);
		assertEquals("HASH JOIN", join.getOperation());
		assertTrue(join.getDetail().startsWith("access: "));
		assertEquals(2, join.getChildren().size());
		assertEquals("TABLE ACCESS FULL", join.getChildren().get(0).getOperation());
		assertEquals("SCOTT.T1", join.getChildren().get(0).getObject());
		assertTrue(join.getChildren().get(0).isFullScan());
		assertEquals(2.0, join.getChildren().get(0).getCost());
		assertEquals(3.0, join.getChildren().get(0).getRows());
		assertFalse(join.getChildren().get(1).isFullScan());

		AbstractExecutionPlan.PlanTable showPlan = Probe.table(List.of("StmtText", "NodeId", "Parent", "PhysicalOp", "LogicalOp", "Argument", "EstimateRows", "TotalSubtreeCost", "Type"),
				new Object[] { "select * from T1 where NAME = 'a'", 1, 0, null, null, null, 1.0, 0.0033, "SELECT" },
				new Object[] { "  |--Clustered Index Scan(OBJECT:([db].[dbo].[T1].[PK_T1]), WHERE:([NAME]='a'))", 2, 1, "Clustered Index Scan", "Clustered Index Scan", "OBJECT:([db].[dbo].[T1].[PK_T1]), WHERE:([NAME]='a')", 1.0, 0.0033, "PLAN_ROW" });
		List<ExecutionPlanNode> sqlserver = invoke(SqlserverExecutionPlan.class, "showPlanTree", showPlan);
		assertEquals(1, sqlserver.size());
		assertEquals("SELECT", sqlserver.get(0).getOperation());
		ExecutionPlanNode scan = sqlserver.get(0).getChildren().get(0);
		assertEquals("Clustered Index Scan", scan.getOperation());
		assertEquals("[db].[dbo].[T1].[PK_T1]", scan.getObject());
		assertTrue(scan.isFullScan());
		assertEquals(0.0033, scan.getCost());
		assertTrue(scan.getDetail().startsWith("Clustered Index Scan("), scan.getDetail());
	}

	@Test
	void PostgreSQL_JSON_과_MySQL_표를_단계로() throws Exception {
		String json = "[{\"Plan\":{\"Node Type\":\"Hash Join\",\"Join Type\":\"Left\",\"Total Cost\":45.5,\"Plan Rows\":100,\"Actual Rows\":90,\"Actual Total Time\":1.25,\"Hash Cond\":\"(b.t1_id = a.id)\","
				+ "\"Plans\":[{\"Node Type\":\"Seq Scan\",\"Relation Name\":\"t2\",\"Total Cost\":20.0,\"Plan Rows\":1000,\"Filter\":\"(memo IS NOT NULL)\"},"
				+ "{\"Node Type\":\"Hash\",\"Total Cost\":12.5,\"Plan Rows\":3,\"Plans\":[{\"Node Type\":\"Index Scan\",\"Relation Name\":\"t1\",\"Index Name\":\"t1_pkey\",\"Total Cost\":12.5,\"Plan Rows\":3,\"Index Cond\":\"(id > 0)\"}]}]}}]";
		List<ExecutionPlanNode> pg = invoke(PostgresqlExecutionPlan.class, "nodes", json);
		assertEquals(1, pg.size());
		assertEquals("Hash Join (Left)", pg.get(0).getOperation());
		assertEquals(45.5, pg.get(0).getCost());
		assertEquals(100.0, pg.get(0).getRows());
		assertEquals(90.0, pg.get(0).getActualRows());
		assertEquals(1.25, pg.get(0).getActualTime());
		assertEquals("Hash Cond: (b.t1_id = a.id)", pg.get(0).getDetail());
		ExecutionPlanNode seq = pg.get(0).getChildren().get(0);
		assertEquals("Seq Scan", seq.getOperation());
		assertEquals("t2", seq.getObject());
		assertTrue(seq.isFullScan());
		ExecutionPlanNode index = pg.get(0).getChildren().get(1).getChildren().get(0);
		assertEquals("t1 / t1_pkey", index.getObject());
		assertEquals("Index Cond: (id > 0)", index.getDetail());
		assertFalse(index.isFullScan());

		AbstractExecutionPlan.PlanTable explain = Probe.table(List.of("id", "select_type", "table", "type", "key", "ref", "rows", "Extra"),
				new Object[] { 1, "SIMPLE", "a", "ALL", null, null, 3, "Using where" },
				new Object[] { 1, "SIMPLE", "b", "ref", "IX_T1", "db.a.ID", 1, null });
		List<ExecutionPlanNode> mysql = invoke(MysqlExecutionPlan.class, "tableNodes", explain);
		assertEquals(2, mysql.size());
		assertEquals("SIMPLE / ALL", mysql.get(0).getOperation());
		assertEquals("a", mysql.get(0).getObject());
		assertTrue(mysql.get(0).isFullScan());
		assertEquals(3.0, mysql.get(0).getRows());
		assertEquals("Using where", mysql.get(0).getDetail());
		assertEquals("key=IX_T1, ref=db.a.ID", mysql.get(1).getDetail());
		assertFalse(mysql.get(1).isFullScan());
	}

	@SuppressWarnings("unchecked")
	private static List<ExecutionPlanNode> invoke(Class<?> type, String name, Object arg) throws Exception {
		java.lang.reflect.Method method = type.getDeclaredMethod(name, arg.getClass());
		method.setAccessible(true);
		return (List<ExecutionPlanNode>) method.invoke(null, arg);
	}
}
