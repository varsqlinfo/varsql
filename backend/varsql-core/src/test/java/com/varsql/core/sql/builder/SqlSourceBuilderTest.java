package com.varsql.core.sql.builder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.type.SQLCommandType;

/**
 * SqlSourceBuilder : 실행기 / 작업이 쓰는 진입점(SQLParserUtils, daracl-sql-parser 위임).
 */
class SqlSourceBuilderTest {

	@Test
	void splitsStatementsAndBindsParameters() {
		List<SqlSource> list = SqlSourceBuilder.parse("select * from t1 where a = #{a};\nupdate t1 set b = #{b} where a = #{a}",
				Map.of("a", "1", "b", "2"), DBVenderType.H2);

		assertEquals(2, list.size());
		assertEquals(SQLCommandType.SELECT, list.get(0).getCommand());
		assertEquals("select * from t1 where a = ?", list.get(0).getQuery());
		assertEquals(1, list.get(0).getParamList().size());
		assertEquals(SQLCommandType.UPDATE, list.get(1).getCommand());
		assertEquals(List.of("2", "1"), list.get(1).getParamList().stream().map(p -> p.getValue()).toList());
	}

	@Test
	void sqlserverStatementsAreSplit() {
		List<SqlSource> list = SqlSourceBuilder.parse("select top 10 * from t1;\nselect 1", Map.of(), DBVenderType.SQLSERVER);
		assertEquals(2, list.size());
		assertEquals(SQLCommandType.SELECT, list.get(0).getCommand());
	}

	@Test
	void missingParameterReturnsErrorCodeAndFallback() {
		ResponseResult<ListResponse<SqlSource>> result = SqlSourceBuilder.parseResponseResult("select * from t1 where a = #{a}", Map.of(), DBVenderType.H2);

		assertEquals(VarsqlAppCode.EC_SQL_MISSING_PARAMETER, result.getHeader().getResultCode());
		assertNotNull(result.getBody().getMetadata(), "누락 파라미터 정보");
		// 실패해도 SQL 전체를 OTHER 문장 하나로 담는다
		assertEquals(SQLCommandType.OTHER, result.getBody().getList().get(0).getCommand());
	}

	@Test
	void dynamicSqlBlocksAreRendered() {
		String sql = "select * from t1 where a = #{a} {{if b != null}} and b = #{b} {{/if}}";
		// 조건에 쓰는 변수도 파라미터로 보내야 한다(값은 null 가능)
		Map<String, String> noB = new java.util.HashMap<>(Map.of("a", "1"));
		noB.put("b", null);
		assertEquals(1, SqlSourceBuilder.getSqlSource(sql, noB, DBVenderType.H2).getParamList().size());
		assertEquals(2, SqlSourceBuilder.getSqlSource(sql, Map.of("a", "1", "b", "2"), DBVenderType.H2).getParamList().size());
	}

	@Test
	void unparsableSqlFallsBackToWholeSql() {
		SqlSource source = SqlSourceBuilder.getSqlSource("select * from ${tbl}", Map.of("tbl", "t1"), DBVenderType.H2);
		// ${} 는 쓸 수 없다 : 파싱하지 않고 원문을 OTHER 문장으로 돌려준다
		assertEquals(SQLCommandType.OTHER, source.getCommand());
		assertNull(source.getParamList());
	}
}
