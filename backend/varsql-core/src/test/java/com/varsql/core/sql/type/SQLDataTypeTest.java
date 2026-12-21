package com.varsql.core.sql.type;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.Time;
import java.sql.Timestamp;
import java.sql.Types;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.exception.SqlParameterConvertException;

/** SQLDataType.setParameter : 변환 후 JDBC setter 호출 확인(PreparedStatement mock) */
class SQLDataTypeTest {

	private final PreparedStatement stmt = mock(PreparedStatement.class);

	@Test
	void stringValuesUseTypedSetters() throws Exception {
		SQLDataType.DATE.setParameter(stmt, 1, "2026-01-01", "fromDate");
		SQLDataType.TIMESTAMP.setParameter(stmt, 2, "2026-01-01 10:00:00", "ts");
		SQLDataType.INTEGER.setParameter(stmt, 3, "12", "n");
		SQLDataType.SMALLINT.setParameter(stmt, 4, "3", "s");
		SQLDataType.BIGINT.setParameter(stmt, 5, "9000000000", "b");
		SQLDataType.NUMERIC.setParameter(stmt, 6, "12.34", "amt");
		SQLDataType.REAL.setParameter(stmt, 7, "1.5", "r");
		SQLDataType.DOUBLE.setParameter(stmt, 8, "2.5", "d");
		SQLDataType.BOOLEAN.setParameter(stmt, 9, "Y", "flag");
		SQLDataType.VARBINARY.setParameter(stmt, 10, "AQI=", "bin");
		SQLDataType.VARCHAR.setParameter(stmt, 11, "abc", "name");
		SQLDataType.TIME.setParameter(stmt, 12, "10:20", "t");
		SQLDataType.TINYINT.setParameter(stmt, 13, "7", "ti");
		SQLDataType.BIT.setParameter(stmt, 14, "1", "bit");

		verify(stmt).setDate(1, Date.valueOf("2026-01-01"));
		verify(stmt).setTimestamp(2, Timestamp.valueOf("2026-01-01 10:00:00"));
		verify(stmt).setInt(3, 12);
		verify(stmt).setShort(4, (short) 3);
		verify(stmt).setLong(5, 9_000_000_000L);
		verify(stmt).setBigDecimal(6, new BigDecimal("12.34"));
		verify(stmt).setFloat(7, 1.5f);
		verify(stmt).setDouble(8, 2.5d);
		verify(stmt).setBoolean(9, true);
		verify(stmt).setBytes(10, new byte[] { 1, 2 });
		verify(stmt).setString(11, "abc");
		verify(stmt).setTime(12, Time.valueOf("10:20:00"));
		verify(stmt).setInt(13, 7);
		verify(stmt).setBoolean(14, true);
	}

	@Test
	void typedValuesAreBoundAsBefore() throws Exception {
		Timestamp ts = Timestamp.valueOf("2026-01-01 10:00:00.123456");
		BigDecimal decimal = new BigDecimal("1.23");
		InputStream stream = new ByteArrayInputStream(new byte[] { 1 });

		SQLDataType.TIMESTAMP.setParameter(stmt, 1, ts);
		SQLDataType.INTEGER.setParameter(stmt, 2, Integer.valueOf(10));
		SQLDataType.DECIMAL.setParameter(stmt, 3, decimal);
		SQLDataType.DATE.setParameter(stmt, 4, java.time.LocalDate.of(2026, 1, 1));
		SQLDataType.VARBINARY.setParameter(stmt, 5, stream);
		SQLDataType.DOUBLE.setParameter(stmt, 6, 1.5d);

		verify(stmt).setTimestamp(1, ts);
		verify(stmt).setInt(2, 10);
		verify(stmt).setBigDecimal(3, decimal);
		verify(stmt).setDate(4, Date.valueOf("2026-01-01"));
		verify(stmt).setBinaryStream(5, stream);
		verify(stmt).setDouble(6, 1.5d);
	}

	/** 기존 버그 : BIGINT 를 setInt 로 넣어 Long 을 못 받음 / NUMERIC 을 setInt 로 넣어 소수점이 잘림 */
	@Test
	void bigintAndNumericAreNotTruncated() throws Exception {
		SQLDataType.BIGINT.setParameter(stmt, 1, Long.MAX_VALUE, "b");
		SQLDataType.NUMERIC.setParameter(stmt, 2, "12.34", "n");

		verify(stmt).setLong(1, Long.MAX_VALUE);
		verify(stmt).setBigDecimal(2, new BigDecimal("12.34"));
		verify(stmt, never()).setInt(anyInt(), anyInt());
	}

	@ParameterizedTest
	@EnumSource(value = SQLDataType.class, names = { "OBJECT", "OTHER", "CURSOR", "ORACLE_CURSOR" }, mode = EnumSource.Mode.EXCLUDE)
	void nullUsesSetNullWithTypeCode(SQLDataType type) throws Exception {
		type.setParameter(stmt, 1, null, "p");

		verify(stmt).setNull(1, type.getTypeCode());
	}

	@Test
	void emptyStringOfNonStringTypeIsNull() throws Exception {
		SQLDataType.DATE.setParameter(stmt, 1, "", "d");
		SQLDataType.VARCHAR.setParameter(stmt, 2, "", "v");

		verify(stmt).setNull(1, Types.DATE);
		verify(stmt).setString(2, "");
	}

	@Test
	void objectTypeKeepsSetObject() throws Exception {
		SQLDataType.OBJECT.setParameter(stmt, 1, "2026-01-01", "p");
		SQLDataType.OBJECT.setParameter(stmt, 2, null, "p");

		verify(stmt).setObject(1, "2026-01-01");
		verify(stmt).setObject(2, null);
		verify(stmt, never()).setNull(anyInt(), anyInt());
	}

	@Test
	void invalidValueThrowsConvertException() {
		SqlParameterConvertException e = assertThrows(SqlParameterConvertException.class,
				() -> SQLDataType.INTEGER.setParameter(stmt, 1, "abc", "n"));

		assertEquals("n", e.getParamName());
		verifyNoInteractions(stmt);
	}

	/** dataType 이름(소문자 포함)이 SQLDataType 으로 매핑된다 */
	@Test
	void parserJdbcTypesAreMapped() {
		for (String name : new String[] { "BIGINT", "BOOLEAN", "DATE", "DOUBLE", "INTEGER", "NUMERIC", "REAL", "SMALLINT", "TIMESTAMP", "VARBINARY", "VARCHAR" }) {
			assertEquals(name, SQLDataType.getSQLDataType(DBVenderType.H2, name.toLowerCase()).name());
		}
	}
}
