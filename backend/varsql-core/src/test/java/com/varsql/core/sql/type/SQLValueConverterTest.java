package com.varsql.core.sql.type;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Base64;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;

import com.varsql.core.exception.SqlParameterConvertException;

class SQLValueConverterTest {

	private static final String PARAM = "p";

	private static Object convert(SQLDataType type, Object value) {
		return SQLValueConverter.convert(type, value, PARAM);
	}

	private static SqlParameterConvertException fail(SQLDataType type, Object value) {
		return assertThrows(SqlParameterConvertException.class, () -> convert(type, value));
	}

	/* ---------- 문자열 변환 ---------- */

	@Test
	void stringToDate() {
		assertEquals(Date.valueOf("2026-01-01"), convert(SQLDataType.DATE, "2026-01-01"));
		assertEquals(Date.valueOf("2026-01-01"), convert(SQLDataType.DATE, "20260101"));
		assertEquals(Date.valueOf("2026-01-01"), convert(SQLDataType.DATE, "  2026-01-01 "));
	}

	@Test
	void stringToTime() {
		assertEquals(Time.valueOf("13:05:00"), convert(SQLDataType.TIME, "13:05"));
		assertEquals(Time.valueOf("13:05:30"), convert(SQLDataType.TIME, "13:05:30"));
	}

	@Test
	void stringToTimestamp() {
		assertEquals(Timestamp.valueOf("2026-01-01 13:05:30"), convert(SQLDataType.TIMESTAMP, "2026-01-01 13:05:30"));
		assertEquals(Timestamp.valueOf("2026-01-01 13:05:30.123"), convert(SQLDataType.TIMESTAMP, "2026-01-01 13:05:30.123"));
		assertEquals(Timestamp.valueOf("2026-01-01 13:05:30"), convert(SQLDataType.TIMESTAMP, "2026-01-01T13:05:30"));
		assertEquals(Timestamp.valueOf("2026-01-01 00:00:00"), convert(SQLDataType.TIMESTAMP, "2026-01-01"));
		assertEquals(Timestamp.valueOf("2026-01-01 00:00:00"), convert(SQLDataType.TIMESTAMP, "20260101"));
	}

	@Test
	void stringToIntegerTypes() {
		assertEquals(-12, convert(SQLDataType.INTEGER, "-12"));
		assertEquals(3, convert(SQLDataType.INTEGER, "+3"));
		assertEquals(7, convert(SQLDataType.TINYINT, "7"));
		assertEquals((short) 300, convert(SQLDataType.SMALLINT, "300"));
		assertEquals(9_000_000_000L, convert(SQLDataType.BIGINT, "9000000000"));
	}

	@Test
	void stringToDecimalTypes() {
		assertEquals(new BigDecimal("1234.56"), convert(SQLDataType.NUMERIC, "1234.56"));
		assertEquals(new BigDecimal("-1E3"), convert(SQLDataType.DECIMAL, "-1E3"));
		assertEquals(1.5f, convert(SQLDataType.REAL, "1.5"));
		assertEquals(1.5f, convert(SQLDataType.FLOAT, "1.5"));
		assertEquals(1.25d, convert(SQLDataType.DOUBLE, "1.25"));
	}

	@ParameterizedTest
	@CsvSource({ "true,true", "TRUE,true", "Y,true", "y,true", "1,true", "false,false", "False,false", "N,false", "n,false", "0,false" })
	void stringToBoolean(String value, boolean expected) {
		assertEquals(expected, convert(SQLDataType.BOOLEAN, value));
		assertEquals(expected, convert(SQLDataType.BIT, value));
	}

	@Test
	void stringToBinaryByBase64() {
		byte[] bytes = "hello".getBytes(StandardCharsets.UTF_8);
		String base64 = Base64.getEncoder().encodeToString(bytes);

		assertArrayEquals(bytes, (byte[]) convert(SQLDataType.VARBINARY, base64));
		assertArrayEquals(bytes, (byte[]) convert(SQLDataType.BINARY, base64));
		assertArrayEquals(bytes, (byte[]) convert(SQLDataType.LONGVARBINARY, base64));
	}

	@Test
	void stringTypesKeepValueAndStringifyOthers() {
		assertEquals(" a b ", convert(SQLDataType.VARCHAR, " a b "));
		assertEquals("12", convert(SQLDataType.VARCHAR, 12));
		assertEquals("x", convert(SQLDataType.CHAR, "x"));
		assertEquals("x", convert(SQLDataType.NVARCHAR, "x"));
	}

	/* ---------- typed 값 그대로 ---------- */

	@Test
	void typedValuesAreKept() {
		Timestamp ts = Timestamp.valueOf("2026-01-01 10:00:00.123456");
		Date date = Date.valueOf("2026-01-01");
		Time time = Time.valueOf("10:00:00");
		BigDecimal decimal = new BigDecimal("12.345");
		byte[] bytes = { 1, 2 };
		InputStream stream = new ByteArrayInputStream(bytes);

		assertSame(ts, convert(SQLDataType.TIMESTAMP, ts));
		assertSame(date, convert(SQLDataType.DATE, date));
		assertSame(time, convert(SQLDataType.TIME, time));
		assertSame(decimal, convert(SQLDataType.DECIMAL, decimal));
		assertSame(bytes, convert(SQLDataType.VARBINARY, bytes));
		assertSame(stream, convert(SQLDataType.BINARY, stream));
		assertEquals(Integer.valueOf(10), convert(SQLDataType.INTEGER, Integer.valueOf(10)));
		assertEquals(Boolean.TRUE, convert(SQLDataType.BOOLEAN, Boolean.TRUE));
		assertEquals(1.5d, convert(SQLDataType.DOUBLE, 1.5d));
	}

	@Test
	void javaTimeValuesAreConverted() {
		assertEquals(Date.valueOf("2026-01-01"), convert(SQLDataType.DATE, LocalDate.of(2026, 1, 1)));
		assertEquals(Time.valueOf("10:20:30"), convert(SQLDataType.TIME, LocalTime.of(10, 20, 30)));
		assertEquals(Timestamp.valueOf("2026-01-01 10:20:30"), convert(SQLDataType.TIMESTAMP, LocalDateTime.of(2026, 1, 1, 10, 20, 30)));

		java.util.Date utilDate = new java.util.Date(Timestamp.valueOf("2026-01-01 10:20:30").getTime());
		assertEquals(new Timestamp(utilDate.getTime()), convert(SQLDataType.TIMESTAMP, utilDate));
		assertEquals(new Date(utilDate.getTime()), convert(SQLDataType.DATE, utilDate));
	}

	@Test
	void otherTypesKeepValue() {
		Object value = new Object();
		assertSame(value, convert(SQLDataType.OBJECT, value));
		assertEquals("2026-01-01", convert(SQLDataType.OBJECT, "2026-01-01"));
		assertEquals("", convert(SQLDataType.OTHER, ""));
	}

	/* ---------- 숫자 변환 ---------- */

	@Test
	void numberConversion() {
		assertEquals(5L, convert(SQLDataType.BIGINT, Integer.valueOf(5)));
		assertEquals(5, convert(SQLDataType.INTEGER, Long.valueOf(5)));
		assertEquals((short) 5, convert(SQLDataType.SMALLINT, Integer.valueOf(5)));
		assertEquals(5, convert(SQLDataType.INTEGER, new BigDecimal("5.00")));
		assertEquals(Long.MAX_VALUE, convert(SQLDataType.BIGINT, BigInteger.valueOf(Long.MAX_VALUE)));
		assertEquals(new BigDecimal("7"), convert(SQLDataType.NUMERIC, Integer.valueOf(7)));
		assertEquals(new BigDecimal("0.1"), convert(SQLDataType.NUMERIC, 0.1f));
		assertEquals(2.0d, convert(SQLDataType.DOUBLE, Integer.valueOf(2)));
		assertEquals(Boolean.TRUE, convert(SQLDataType.BOOLEAN, 1));
		assertEquals(Boolean.FALSE, convert(SQLDataType.BIT, 0L));
	}

	@Test
	void numberOutOfRangeFails() {
		fail(SQLDataType.INTEGER, Long.valueOf(Integer.MAX_VALUE + 1L));
		fail(SQLDataType.INTEGER, "2147483648");
		fail(SQLDataType.SMALLINT, 40000);
		fail(SQLDataType.BIGINT, new BigInteger("9223372036854775808"));
		fail(SQLDataType.INTEGER, new BigDecimal("1.5"));
		fail(SQLDataType.INTEGER, 1.5d);
		fail(SQLDataType.REAL, "1E40");
		fail(SQLDataType.BOOLEAN, 2);
	}

	/* ---------- null / 빈 문자열 ---------- */

	@ParameterizedTest
	@EnumSource(SQLDataType.class)
	void nullStaysNull(SQLDataType type) {
		assertNull(convert(type, null));
	}

	@Test
	void emptyString() {
		assertEquals("", convert(SQLDataType.VARCHAR, ""));
		assertEquals("", convert(SQLDataType.CHAR, ""));
		assertNull(convert(SQLDataType.DATE, ""));
		assertNull(convert(SQLDataType.DATE, "   "));
		assertNull(convert(SQLDataType.INTEGER, ""));
		assertNull(convert(SQLDataType.TIMESTAMP, ""));
		assertNull(convert(SQLDataType.BOOLEAN, ""));
		assertNull(convert(SQLDataType.VARBINARY, ""));
	}

	/* ---------- 변환 실패 ---------- */

	@Test
	void invalidDateFailsWithDetail() {
		SqlParameterConvertException e = assertThrows(SqlParameterConvertException.class,
				() -> SQLValueConverter.convert(SQLDataType.DATE, "2026-13-40", "fromDate"));

		assertEquals("fromDate", e.getParamName());
		assertEquals("DATE", e.getJdbcType());
		assertEquals(SQLValueConverter.FORMAT_DATE, e.getExpectedFormat());
		assertEquals("2026-13-40", e.getValue());
		assertTrue(e.getErrorMessage().contains("fromDate"));
		assertTrue(e.getErrorMessage().contains("DATE"));
		assertTrue(e.getErrorMessage().contains(SQLValueConverter.FORMAT_DATE));
		assertEquals(SqlParameterConvertException.MESSAGE_CODE, "dataSource.sql.error.paramType");
	}

	@Test
	void invalidIntegerFailsWithDetail() {
		SqlParameterConvertException e = assertThrows(SqlParameterConvertException.class,
				() -> SQLValueConverter.convert(SQLDataType.INTEGER, "abc", "n"));

		assertEquals("n", e.getParamName());
		assertEquals("INTEGER", e.getJdbcType());
		assertEquals(SQLValueConverter.FORMAT_INTEGER, e.getExpectedFormat());
	}

	@ParameterizedTest
	@ValueSource(strings = { "2026-02-30", "2026/01/01", "01-01-2026", "2026-1-1" })
	void invalidDateFormats(String value) {
		fail(SQLDataType.DATE, value);
	}

	@Test
	void otherInvalidValues() {
		fail(SQLDataType.INTEGER, "1.0");
		fail(SQLDataType.INTEGER, "1E3");
		fail(SQLDataType.NUMERIC, "12,34");
		fail(SQLDataType.DOUBLE, "NaN");
		fail(SQLDataType.BOOLEAN, "yes");
		fail(SQLDataType.TIME, "25:00");
		fail(SQLDataType.TIMESTAMP, "2026-01-01 25:00:00");
		fail(SQLDataType.VARBINARY, "***");
		fail(SQLDataType.DATE, Integer.valueOf(1));
	}

	@Test
	void valueIsTruncatedInError() {
		String longValue = "x".repeat(200);

		SqlParameterConvertException e = fail(SQLDataType.INTEGER, longValue);

		assertEquals(SqlParameterConvertException.MAX_VALUE_LENGTH + "...".length(), e.getValue().length());
		assertFalse(e.getErrorMessage().contains(longValue));
	}
}
