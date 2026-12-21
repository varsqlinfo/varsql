package com.varsql.core.sql.type;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.Statement;

import org.junit.jupiter.api.Test;

import com.varsql.core.exception.SqlParameterConvertException;

/**
 * 화면에서 문자열로 받은 파라미터(#{id,dataType=INTEGER} 등)를 실제 H2 에 바인딩한다.
 * 예전에는 (int) obj 변환으로 ClassCastException, BIGINT 는 setInt, NUMERIC 은 소수부가 잘렸다.
 */
class SQLDataTypeH2Test {

	@Test
	void stringValuesAreBoundByType() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:sql_data_type_h2", "sa", "");
				Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (I INT, B BIGINT, N NUMERIC(20,3), D DATE, F BOOLEAN)");

			try (PreparedStatement pstmt = conn.prepareStatement("INSERT INTO T VALUES (?, ?, ?, ?, ?)")) {
				SQLDataType.INTEGER.setParameter(pstmt, 1, " 42 ", "i");
				SQLDataType.BIGINT.setParameter(pstmt, 2, "9000000000", "b");
				SQLDataType.NUMERIC.setParameter(pstmt, 3, "12.345", "n");
				SQLDataType.DATE.setParameter(pstmt, 4, "20261220", "d");
				SQLDataType.BOOLEAN.setParameter(pstmt, 5, "Y", "f");
				pstmt.executeUpdate();
			}

			try (ResultSet rs = stmt.executeQuery("SELECT I, B, N, D, F FROM T")) {
				rs.next();
				assertEquals(42, rs.getInt(1));
				assertEquals(9000000000L, rs.getLong(2));
				assertEquals(new BigDecimal("12.345"), rs.getBigDecimal(3));
				assertEquals("2026-12-20", rs.getDate(4).toString());
				assertEquals(true, rs.getBoolean(5));
			}

			// 빈 문자열은 null
			try (PreparedStatement pstmt = conn.prepareStatement("SELECT CAST(? AS INT) IS NULL")) {
				SQLDataType.INTEGER.setParameter(pstmt, 1, "", "i");
				try (ResultSet rs = pstmt.executeQuery()) {
					rs.next();
					assertEquals(true, rs.getBoolean(1));
				}
			}

			// 숫자가 아니면 파라미터 이름이 담긴 변환 오류
			try (PreparedStatement pstmt = conn.prepareStatement("SELECT ?")) {
				SqlParameterConvertException e = assertThrows(SqlParameterConvertException.class,
						() -> SQLDataType.INTEGER.setParameter(pstmt, 1, "abc", "userId"));
				assertEquals("userId", e.getParamName());
			}
		}
	}
}
