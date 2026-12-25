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
}
