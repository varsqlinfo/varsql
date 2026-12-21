package com.varsql.core.sql.util;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.sql.CallableStatement;
import java.sql.PreparedStatement;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.daracl.sql.dynamic.DynamicSqlParameter;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.mapping.ParameterMapping;
import com.varsql.core.sql.mapping.ParameterMode;

class SQLParamUtilsTest {

	/** DynamicSqlUtil 이 확정한 값을 가진 ParameterMapping */
	private static ParameterMapping mapping(String property, Object value, Map<String, String> options) {
		return ParameterMapping.of(DBVenderType.H2, new DynamicSqlParameter(1, property, null, value, null, null, options));
	}

	@Test
	void mappingOfKeepsPropertyValueAndMode() {
		ParameterMapping param = mapping("userId", "admin", Map.of("mode", "OUT"));

		assertEquals("userId", param.getProperty());
		assertEquals("admin", param.getValue());
		assertTrue(param.isValueBound());
		assertEquals(ParameterMode.OUT, param.getMode());
	}

	@Test
	void setSqlParameterBindsBoundValueByObject() throws Exception {
		PreparedStatement stmt = mock(PreparedStatement.class);

		SqlSource source = new SqlSource();
		source.setParamList(List.of(mapping("userId", "admin", Map.of())));

		SQLParamUtils.setSqlParameter(stmt, source);

		verify(stmt).setObject(1, "admin");
	}

	@Test
	void setSqlParameterDoesNothingWhenParamListIsNull() throws Exception {
		PreparedStatement stmt = mock(PreparedStatement.class);
		SqlSource source = new SqlSource();

		assertDoesNotThrow(() -> SQLParamUtils.setSqlParameter(stmt, source));
		verifyNoInteractions(stmt);
	}

	@Test
	void setCallableParameterBindsInParameterByObject() throws Exception {
		CallableStatement stmt = mock(CallableStatement.class);

		SqlSource source = new SqlSource();
		source.setParamList(List.of(mapping("userId", "admin", Map.of("mode", "IN"))));

		SQLParamUtils.setCallableParameter(stmt, source);

		verify(stmt).setObject(1, "admin");
	}
}
