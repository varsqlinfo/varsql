package com.varsql.core.sql.util;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.sql.CallableStatement;
import java.sql.Connection;
import java.sql.Date;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;

import com.daracl.sql.dynamic.DynamicSqlParameter;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.SqlParameterConvertException;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.mapping.ParameterMapping;

/** #{p,jdbcType=...} 를 문자열 값으로 H2 메모리 DB 에 실제 바인딩해 실행한다(SQLParserUtils → SQLUtils.sqlExecute 경로) */
class SQLParamJdbcTypeH2Test {

	private Connection conn;

	/** SQLResultSetUtils.resultSetHandler 가 커넥션 설정(useColumnLabel)을 ConnectionInfoManager 에서 찾는다 */
	private MockedStatic<ConnectionInfoManager> connectionInfoManager;

	@BeforeEach
	void setUp() throws Exception {
		ConnectionInfo connectionInfo = mock(ConnectionInfo.class);
		when(connectionInfo.isUseColumnLabel()).thenReturn(true);
		ConnectionInfoManager manager = mock(ConnectionInfoManager.class);
		when(manager.getConnectionInfo(anyString())).thenReturn(connectionInfo);
		connectionInfoManager = mockStatic(ConnectionInfoManager.class);
		connectionInfoManager.when(ConnectionInfoManager::getInstance).thenReturn(manager);

		String url = "jdbc:h2:mem:jdbctype_" + UUID.randomUUID().toString().replace("-", "") + ";DB_CLOSE_DELAY=-1";
		conn = DriverManager.getConnection(url, "sa", "");
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("create table T1 (ID int, D date, TS timestamp, N int, B bigint, AMT numeric(10,2), R real, DB double, S smallint, FLAG boolean, NAME varchar(50), BIN varbinary(10))");
			stmt.execute("insert into T1 values (1, date '2025-12-31', timestamp '2025-12-31 10:00:00', 10, 9000000000, 12.34, 1.5, 2.5, 3, true, 'a', X'0102')");
			stmt.execute("insert into T1 values (2, date '2026-01-01', timestamp '2026-01-01 10:00:00', 10, 9000000001, 99.99, 2.5, 3.5, 4, false, 'b', X'0304')");
			stmt.execute("insert into T1 values (3, date '2026-01-02', timestamp '2026-01-02 10:00:00', 20, 9000000002, 0.01, 3.5, 4.5, 5, true, 'c', X'0506')");
		}
	}

	@AfterEach
	void tearDown() throws Exception {
		connectionInfoManager.close();
		conn.close();
	}

	private SqlSourceResultVO execute(String sql, Map<String, Object> params) throws Exception {
		List<SqlSource> sources = SQLParserUtils.parseResponseResult(null, sql, params, DBVenderType.H2).getBody().getList();
		assertEquals(1, sources.size());

		SqlSource source = sources.get(0);
		source.setResult(new SqlSourceResultVO());

		SqlStatementInfo info = new SqlStatementInfo();
		info.setDatabaseInfo(DatabaseInfo.builder().vconnid("h2test").type(DBVenderType.H2.name()).build());
		info.setLimit(100);
		info.setSqlParamMap(new HashMap<>(params));

		return SQLUtils.sqlExecute(info, conn, source, false);
	}

	private static List<Object> ids(SqlSourceResultVO result) {
		return result.getData().stream().map(row -> ((Map<?, ?>) row).get("ID")).toList();
	}

	@Test
	void dateAndIntegerStringParams() throws Exception {
		SqlSourceResultVO result = execute("select ID from T1 where D >= #{fromDate,jdbcType=DATE} and N = #{n,jdbcType=INTEGER} order by ID",
				Map.of("fromDate", "2026-01-01", "n", "10"));

		assertEquals(List.of(2), ids(result));
	}

	@Test
	void compactDateFormat() throws Exception {
		SqlSourceResultVO result = execute("select ID from T1 where D = #{d,jdbcType=DATE}", Map.of("d", "20260102"));

		assertEquals(List.of(3), ids(result));
	}

	@Test
	void allParserJdbcTypesWithStringValues() throws Exception {
		Map<String, Object> params = new HashMap<>();
		params.put("ts", "2026-01-01 10:00:00");
		params.put("b", "9000000001");
		params.put("amt", "99.99");
		params.put("r", "2.5");
		params.put("db", "3.5");
		params.put("s", "4");
		params.put("flag", "N");
		params.put("name", "b");
		params.put("bin", "AwQ=");	// 0x0304

		SqlSourceResultVO result = execute("select ID from T1 where TS = #{ts,jdbcType=TIMESTAMP} and B = #{b,jdbcType=BIGINT}"
				+ " and AMT = #{amt,jdbcType=NUMERIC} and R = #{r,jdbcType=REAL} and DB = #{db,jdbcType=DOUBLE}"
				+ " and S = #{s,jdbcType=SMALLINT} and FLAG = #{flag,jdbcType=BOOLEAN} and NAME = #{name,jdbcType=VARCHAR}"
				+ " and BIN = #{bin,jdbcType=VARBINARY}", params);

		assertEquals(List.of(2), ids(result));
	}

	@Test
	void bigintMaxValueAndNumericScaleAreKept() throws Exception {
		SqlSourceResultVO result = execute("select cast(#{b,jdbcType=BIGINT} as bigint) as B, cast(#{amt,jdbcType=NUMERIC} as numeric(10,2)) as AMT",
				Map.of("b", Long.MAX_VALUE, "amt", "12.34"));

		Map<?, ?> row = (Map<?, ?>) result.getData().get(0);
		// 화면에 보낼 값은 JavaScript number 범위(2^53 - 1)를 넘으면 문자열로 온다(DefaultDataType.jsSafeNumber). 값 자체는 그대로다
		assertEquals(String.valueOf(Long.MAX_VALUE), String.valueOf(row.get("B")));
		assertEquals(0, new BigDecimal("12.34").compareTo(new BigDecimal(String.valueOf(row.get("AMT")))));
	}

	@Test
	void nullParamIsBoundAsNull() throws Exception {
		Map<String, Object> params = new HashMap<>();
		params.put("d", "");

		SqlSourceResultVO result = execute("select ID from T1 where #{d,jdbcType=DATE} is null order by ID", params);

		assertEquals(List.of(1, 2, 3), ids(result));
	}

	@Test
	void dynamicSqlWithAndWithoutValue() throws Exception {
		String sql = "select ID from T1 where 1 = 1 {{if fromDate != null and fromDate != ''}}AND D >= #{fromDate,jdbcType=DATE}{{/if}} order by ID";

		assertEquals(List.of(2, 3), ids(execute(sql, Map.of("fromDate", "2026-01-01"))));
		assertEquals(List.of(1, 2, 3), ids(execute(sql, Map.of("fromDate", ""))));
	}

	@Test
	void invalidValueThrowsConvertException() {
		SqlParameterConvertException e = assertThrows(SqlParameterConvertException.class,
				() -> execute("select ID from T1 where D >= #{fromDate,jdbcType=DATE}", Map.of("fromDate", "2026-13-40")));

		assertEquals("fromDate", e.getParamName());
		assertEquals("DATE", e.getJdbcType());
	}

	/** 파라미터 없는 기존 동작(jdbcType 없음 → setObject) 회귀 */
	@Test
	void paramWithoutJdbcTypeUsesSetObject() throws Exception {
		assertEquals(List.of(2), ids(execute("select ID from T1 where NAME = #{name}", Map.of("name", "b"))));
	}

	/** CallableStatement IN 파라미터도 같은 변환을 탄다 */
	@Test
	void callableInParametersAreConverted() throws Exception {
		SqlSource source = new SqlSource();
		source.setParamList(List.of(
				mapping("d", "2026-01-01", Map.of("jdbcType", "DATE", "mode", "IN")),
				mapping("n", "42", Map.of("jdbcType", "INTEGER")),
				mapping("amt", "12.34", Map.of("jdbcType", "NUMERIC"))));

		try (CallableStatement stmt = conn.prepareCall("select cast(? as date), cast(? as int), cast(? as numeric(10,2))")) {
			SQLParamUtils.setCallableParameter(stmt, source);

			try (ResultSet rs = stmt.executeQuery()) {
				assertTrue(rs.next());
				assertEquals(Date.valueOf("2026-01-01"), rs.getDate(1));
				assertEquals(42, rs.getInt(2));
				assertEquals(new BigDecimal("12.34"), rs.getBigDecimal(3));
			}
		}
	}

	private static ParameterMapping mapping(String property, Object value, Map<String, String> options) {
		return ParameterMapping.of(DBVenderType.H2, new DynamicSqlParameter(1, property, null, value, null, null, options));
	}
}
