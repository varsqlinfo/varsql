package com.varsql.core.db.datatype;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;

/**
 * 숫자 칼럼의 NULL 은 null 로 읽어야 한다.
 * 기본형(getInt 등)으로만 읽으면 NULL 이 0 이 되어 SQL 결과와 데이터 내보내기에 0 으로 나왔다.
 */
class DefaultDataTypeNullTest {

	private static final DefaultDataType[] NUMBER_TYPES = {
		DefaultDataType.TINYINT, DefaultDataType.SMALLINT, DefaultDataType.INTEGER, DefaultDataType.INT, DefaultDataType.BIGINT
		, DefaultDataType.FLOAT, DefaultDataType.REAL, DefaultDataType.DOUBLE
	};

	private static Object read(DefaultDataType type, ResultSet rs, int index) throws Exception {
		return type.getResultSetHandler().getValue(type, rs, index, DataExceptionReturnType.ERROR, true);
	}

	@Test
	void 숫자_칼럼의_NULL_은_null_로_읽는다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_null_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (A TINYINT, B SMALLINT, C INT, D INT, E BIGINT, F FLOAT, G REAL, H DOUBLE)");
			stmt.execute("INSERT INTO T VALUES (NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL)");
			stmt.execute("INSERT INTO T VALUES (0, 0, 0, 0, 0, 0, 0, 0)");
			stmt.execute("INSERT INTO T VALUES (7, 7, 7, 7, 7, 7, 7, 7)");

			try (ResultSet rs = stmt.executeQuery("SELECT * FROM T ORDER BY C NULLS FIRST")) {
				rs.next();
				for (int i = 0; i < NUMBER_TYPES.length; i++) {
					assertNull(read(NUMBER_TYPES[i], rs, i + 1), NUMBER_TYPES[i].name());
				}
				// 0 은 0 그대로
				rs.next();
				for (int i = 0; i < NUMBER_TYPES.length; i++) {
					assertEquals(0d, ((Number) read(NUMBER_TYPES[i], rs, i + 1)).doubleValue(), NUMBER_TYPES[i].name());
				}
				rs.next();
				for (int i = 0; i < NUMBER_TYPES.length; i++) {
					assertEquals(7d, ((Number) read(NUMBER_TYPES[i], rs, i + 1)).doubleValue(), NUMBER_TYPES[i].name());
				}
			}
		}
	}

	@Test
	void DECIMAL_과_NUMERIC_의_NULL_은_null_로_읽는다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_decimal_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (ID INT, A DECIMAL(12,2), B NUMERIC(12,2))");
			stmt.execute("INSERT INTO T VALUES (1, NULL, NULL)");
			stmt.execute("INSERT INTO T VALUES (2, 0, 0)");
			stmt.execute("INSERT INTO T VALUES (3, 1234.56, 1234.56)");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B FROM T ORDER BY ID")) {
				rs.next();
				assertNull(read(DefaultDataType.DECIMAL, rs, 1));
				assertNull(read(DefaultDataType.NUMERIC, rs, 2));
				rs.next();
				assertEquals(0d, ((Number) read(DefaultDataType.DECIMAL, rs, 1)).doubleValue());
				assertEquals(0d, ((Number) read(DefaultDataType.NUMERIC, rs, 2)).doubleValue());
				rs.next();
				assertEquals(1234.56d, ((Number) read(DefaultDataType.DECIMAL, rs, 1)).doubleValue());
				assertEquals(1234.56d, ((Number) read(DefaultDataType.NUMERIC, rs, 2)).doubleValue());
			}
		}
	}

	@Test
	void 화면에_보낼_큰_수는_정밀도가_깨지지_않게_문자열로_돌려준다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_big_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (ID INT, A BIGINT, B DECIMAL(30,0), C DECIMAL(30,10))");
			stmt.execute("INSERT INTO T VALUES (1, 9007199254740993, 123456789012345678901234567890, 12345678901234567890.0123456789)");
			stmt.execute("INSERT INTO T VALUES (2, 9007199254740991, 10, 1.5)");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B, C FROM T ORDER BY ID")) {
				rs.next();
				// JavaScript number(2^53 - 1)를 넘으면 문자열
				assertEquals("9007199254740993", read(DefaultDataType.BIGINT, rs, 1));
				assertEquals("123456789012345678901234567890", read(DefaultDataType.DECIMAL, rs, 2));
				assertEquals("12345678901234567890.0123456789", read(DefaultDataType.DECIMAL, rs, 3));
				// 내보내기(isFormatValue = false)는 숫자 그대로
				assertEquals(9007199254740993L, DefaultDataType.BIGINT.getResultSetHandler().getValue(DefaultDataType.BIGINT, rs, 1, DataExceptionReturnType.ERROR, false));
				rs.next();
				// 범위 안의 값은 숫자 그대로
				assertEquals(9007199254740991L, read(DefaultDataType.BIGINT, rs, 1));
				assertEquals(10d, ((Number) read(DefaultDataType.DECIMAL, rs, 2)).doubleValue());
				assertEquals(1.5d, ((Number) read(DefaultDataType.DECIMAL, rs, 3)).doubleValue());
			}
		}
	}
	@Test
	void BOOLEAN_의_NULL_은_false_가_아니라_null_로_읽는다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_boolean_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (ID INT, A BOOLEAN)");
			stmt.execute("INSERT INTO T VALUES (1, NULL), (2, FALSE), (3, TRUE)");

			try (ResultSet rs = stmt.executeQuery("SELECT A FROM T ORDER BY ID")) {
				rs.next();
				assertNull(read(DefaultDataType.BOOLEAN, rs, 1));
				rs.next();
				assertEquals(false, read(DefaultDataType.BOOLEAN, rs, 1));
				rs.next();
				assertEquals(true, read(DefaultDataType.BOOLEAN, rs, 1));
			}
		}
	}

	@Test
	void 바이트_배열과_드라이버_객체는_화면으로_보낼_수_있는_값으로_바꾼다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_object_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (ID INT, A VARBINARY(16), B UUID)");
			stmt.execute("INSERT INTO T VALUES (1, X'CAFE', '123e4567-e89b-12d3-a456-426614174000')");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B FROM T")) {
				rs.next();
				// 기본 처리기 : byte[] 는 [B@... 주소가 아니라 "타입 이름 BINARY"
				assertEquals("OTHER BINARY", read(DefaultDataType.OTHER, rs, 1));
				// 객체를 그대로 돌려주던 타입(JAVA_OBJECT 등)은 글자로 바꾼다
				assertEquals("123e4567-e89b-12d3-a456-426614174000", read(DefaultDataType.JAVA_OBJECT, rs, 2));
			}
		}
		assertEquals("{\"a\":1}", com.varsql.core.db.datatype.handler.ResultSetHandler.safeValue(new DataType() {
			public int getTypeCode() { return java.sql.Types.OTHER; }
			public String getTypeName() { return "JSON"; }
			public String getViewTypeName(String typeName) { return "JSON"; }
			public int getDefaultSize() { return 0; }
			public boolean isExcludeImportColumn() { return false; }
			public DBColumnMetaInfo getJDBCDataTypeMetaInfo() { return DBColumnMetaInfo.OTHER; }
			public com.varsql.core.db.datatype.handler.StatementHandler getStatementHandler() { return null; }
			public com.varsql.core.db.datatype.handler.ResultSetHandler getResultSetHandler() { return null; }
			public com.varsql.core.db.datatype.handler.MetaDataHandler getMetaDataHandler() { return null; }
		}, "{\"a\":1}".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
	}
	@Test
	void 배열과_주소만_나오는_객체는_내용이_보이게_바꾼다() throws Exception {
		assertEquals("[1, 2, 3]", com.varsql.core.db.datatype.handler.ResultSetHandler.safeValue(DefaultDataType.OTHER, new int[] { 1, 2, 3 }));
		assertEquals("[[a, b], [c]]", com.varsql.core.db.datatype.handler.ResultSetHandler.safeValue(DefaultDataType.OTHER, new Object[] { new String[] { "a", "b" }, new String[] { "c" } }));
		assertEquals("10.0.0.1", com.varsql.core.db.datatype.handler.ResultSetHandler.safeValue(DefaultDataType.OTHER, java.net.InetAddress.getByAddress(new byte[] { 10, 0, 0, 1 })));

		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:datatype_array_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (ID INT, A INTEGER ARRAY, B VARCHAR(30))");
			stmt.execute("INSERT INTO T VALUES (1, ARRAY[1, 2, 3], '날짜 아님')");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B FROM T")) {
				rs.next();
				// java.sql.Array 는 드라이버의 toString(ar0: ARRAY [1, 2, 3]) 대신 내용만 보여 준다
				assertEquals("[1, 2, 3]", read(DefaultDataType.ARRAY, rs, 1));
				// 날짜로 바꿀 수 없는 값은 오류 대신 저장된 글자를 돌려준다
				assertEquals("날짜 아님", read(DefaultDataType.DATE, rs, 2));
				assertEquals("날짜 아님", read(DefaultDataType.TIMESTAMP, rs, 2));
			}
		}
	}
}
