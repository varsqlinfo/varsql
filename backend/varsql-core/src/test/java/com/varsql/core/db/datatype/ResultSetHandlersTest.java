package com.varsql.core.db.datatype;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.sql.Timestamp;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.datatype.handler.ResultSetHandlers;
import com.varsql.db.ext.cubrid.CubridDataTypeFactory;
import com.varsql.db.ext.h2.H2DataTypeFactory;
import com.varsql.db.ext.mysql.MysqlDataTypeFactory;

/**
 * 드라이버마다 다르게 오는 값을 화면에 맞게 읽는 처리기.
 * 기대 값은 실제 DB(도커)에서 드라이버가 준 값으로 확인한 것이다(2026-12-26).
 */
class ResultSetHandlersTest {

	@Test
	void 비트_바이트는_정렬_방향에_맞춰_비트_문자열로_바꾼다() {
		// CUBRID(왼쪽 정렬) : BIT(8) B'10101010' → AA, BIT(5) B'00010' → 10, BIT(1) B'1' → 80
		assertEquals("10101010", ResultSetHandlers.bitText(new byte[] { (byte)0xAA }, 8, false));
		assertEquals("00010", ResultSetHandlers.bitText(new byte[] { 0x10 }, 5, false));
		assertEquals("1", ResultSetHandlers.bitText(new byte[] { (byte)0x80 }, 1, false));
		assertEquals("1100101011111110", ResultSetHandlers.bitText(new byte[] { (byte)0xCA, (byte)0xFE }, 16, false));

		// MySQL / MariaDB(오른쪽 정렬) : BIT(5) b'00010' → 02, BIT(12) b'101011110000' → 0AF0
		assertEquals("10101010", ResultSetHandlers.bitText(new byte[] { (byte)0xAA }, 8, true));
		assertEquals("00010", ResultSetHandlers.bitText(new byte[] { 0x02 }, 5, true));
		assertEquals("101011110000", ResultSetHandlers.bitText(new byte[] { 0x0A, (byte)0xF0 }, 12, true));

		// 바이트가 모자라면 0 으로 채운다
		assertEquals("0000000000000010", ResultSetHandlers.bitText(new byte[] { 0x02 }, 16, true));
	}

	@Test
	void 이진_컬럼을_BIT_처리기로_읽으면_길이만큼의_비트_문자열이_나온다() throws Exception {
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:bit_handler_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (A BINARY(1), B BINARY(2), C BOOLEAN)");
			stmt.execute("INSERT INTO T VALUES (X'AA', X'0AF0', TRUE)");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B, C FROM T")) {
				rs.next();
				// 길이(precision)가 1 보다 크면 바이트를 비트로 푼다. H2 BINARY(n) 의 길이는 바이트 수라 앞(왼쪽 정렬) / 뒤(오른쪽 정렬)에서 잘린다
				assertEquals("1", ResultSetHandlers.bit(false).getValue(DefaultDataType.BIT, rs, 1, DataExceptionReturnType.ERROR, true));
				assertEquals("00", ResultSetHandlers.bit(false).getValue(DefaultDataType.BIT, rs, 2, DataExceptionReturnType.ERROR, true));
				assertEquals("00", ResultSetHandlers.bit(true).getValue(DefaultDataType.BIT, rs, 2, DataExceptionReturnType.ERROR, true));
				// 한 자리 BIT 은 드라이버 값(Boolean) 그대로
				assertEquals(Boolean.TRUE, DefaultDataType.BIT.getResultSetHandler().getValue(DefaultDataType.BIT, rs, 3, DataExceptionReturnType.ERROR, true));
			}
		}
	}

	@Test
	void H2_의_시간대_타입은_시간대가_보이게_읽고_내보내기_값은_기준_타입과_같다() throws Exception {
		H2DataTypeFactory factory = new H2DataTypeFactory();
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:zoned_handler_test", "sa", ""); Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T (A TIME WITH TIME ZONE, B TIMESTAMP WITH TIME ZONE)");
			stmt.execute("INSERT INTO T VALUES (TIME WITH TIME ZONE '10:20:30+09:00', TIMESTAMP WITH TIME ZONE '2026-01-02 10:20:30.123+09:00')");
			stmt.execute("INSERT INTO T VALUES (NULL, NULL)");

			try (ResultSet rs = stmt.executeQuery("SELECT A, B FROM T")) {
				rs.next();
				DataType time = factory.getDataType(0, rs.getMetaData().getColumnTypeName(1));
				DataType timestamp = factory.getDataType(0, rs.getMetaData().getColumnTypeName(2));

				assertEquals("10:20:30+09", time.getResultSetHandler().getValue(time, rs, 1, DataExceptionReturnType.ERROR, true));
				assertEquals("2026-01-02 10:20:30.123+09", timestamp.getResultSetHandler().getValue(timestamp, rs, 2, DataExceptionReturnType.ERROR, true));

				// 내보내기 값은 TIMESTAMP 처리기가 주는 값과 같다
				Object raw = timestamp.getResultSetHandler().getValue(timestamp, rs, 2, DataExceptionReturnType.ERROR, false);
				assertEquals(DefaultDataType.TIMESTAMP.getResultSetHandler().getValue(DefaultDataType.TIMESTAMP, rs, 2, DataExceptionReturnType.ERROR, false), raw);
				assertNotNull(raw);
				if(raw instanceof Timestamp) assertEquals(123000000, ((Timestamp)raw).getNanos());

				rs.next();
				assertEquals(null, time.getResultSetHandler().getValue(time, rs, 1, DataExceptionReturnType.ERROR, true));
				assertEquals(null, timestamp.getResultSetHandler().getValue(timestamp, rs, 2, DataExceptionReturnType.ERROR, true));
			}
		}
	}

	@Test
	void DB_별_타입_정의가_이름으로_찾아진다() {
		MysqlDataTypeFactory mysql = new MysqlDataTypeFactory();
		assertEquals("BIT", mysql.getDataType(0, "BIT").getTypeName());
		assertEquals("YEAR", mysql.getDataType(0, "YEAR").getTypeName());
		// YEAR 를 올려도 DATE 는 기본 DATE 로 찾아진다(이름, 타입 코드 모두)
		assertEquals(DefaultDataType.DATE, mysql.getDataType(0, "DATE"));
		assertEquals(DefaultDataType.DATE, mysql.getDataType(java.sql.Types.DATE, null));

		CubridDataTypeFactory cubrid = new CubridDataTypeFactory();
		assertEquals("BIT VARYING", cubrid.getDataType(0, "BIT VARYING").getTypeName());
		assertEquals("TIMESTAMPTZ", cubrid.getDataType(0, "TIMESTAMPTZ").getTypeName());
		assertEquals(DefaultDataType.VARBINARY, cubrid.getDataType(java.sql.Types.VARBINARY, null));
	}

	@Test
	void Altibase_고유_타입은_드라이버_타입_이름으로_찾아진다() {
		com.varsql.db.ext.altibase.AltibaseDataTypeFactory altibase = new com.varsql.db.ext.altibase.AltibaseDataTypeFactory();
		for(String name : new String[] { "BYTE", "VARBYTE", "NIBBLE", "BIT", "VARBIT" }) {
			assertEquals(name, altibase.getDataType(0, name).getTypeName());
		}
		// GEOMETRY 는 결과 컬럼의 타입 이름이 BINARY(10003)로 온다. 스트림으로 읽는 기본 BINARY 가 아니어야 한다
		assertEquals(10003, altibase.getDataType(0, "BINARY").getTypeCode());
		// DATE 는 시분초를 가진다
		assertEquals(java.sql.Types.TIMESTAMP, altibase.getDataType(0, "DATE").getTypeCode());
	}
}
