package com.varsql.db.ext.derby;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.DatabaseMetaData;

import org.junit.jupiter.api.Test;

/** Derby 함수 / 프로시저 인자 방향(JDBC 표준 메타의 COLUMN_TYPE 값) */
class DerbyDBMetaTest {

	@Test
	void 함수_인자_방향() {
		assertEquals("IN", DerbyDBMeta.argumentMode(DatabaseMetaData.functionColumnIn, true));
		assertEquals("OUT", DerbyDBMeta.argumentMode(DatabaseMetaData.functionColumnOut, true));
		assertEquals("INOUT", DerbyDBMeta.argumentMode(DatabaseMetaData.functionColumnInOut, true));
	}

	@Test
	void 프로시저_인자_방향은_함수와_값이_다르다() {
		assertEquals("IN", DerbyDBMeta.argumentMode(DatabaseMetaData.procedureColumnIn, false));
		assertEquals("OUT", DerbyDBMeta.argumentMode(DatabaseMetaData.procedureColumnOut, false));
		assertEquals("INOUT", DerbyDBMeta.argumentMode(DatabaseMetaData.procedureColumnInOut, false));
	}
}
