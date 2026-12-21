package com.varsql.core.sql.util;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.type.SQLCommandType;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.sql.dynamic.DynamicSqlException;
import com.daracl.sql.dynamic.DynamicSqlResult;
import com.daracl.sql.parser.SqlParserException;
import com.daracl.sql.parser.dialect.SqlDialectType;

class SQLParserUtilsTest {

	/** parseResponseResult 로 SqlSource 목록을 얻는다. 오류로 기본 SqlSource 로 대체되지 않았는지(resultMessage 없음)도 확인한다 */
	private static List<SqlSource> parse(String sqlId, String sql, Map<String, ?> param, DBVenderType dbType) {
		ResponseResult<ListResponse<SqlSource>> result = SQLParserUtils.parseResponseResult(sqlId, sql, param, dbType);

		assertNull(result.getHeader().getResultMessage());
		return result.getBody().getList();
	}

	@Test
	void parseDetectsSelectCommand() {
		List<SqlSource> sources = parse(null, "select 1 from dual", null, DBVenderType.ORACLE);

		assertEquals(1, sources.size());
		assertEquals(SQLCommandType.SELECT, sources.get(0).getCommand());
		assertTrue(sources.get(0).getQuery().toLowerCase().contains("select"));
	}

	@Test
	void parseDetectsInsertCommand() {
		List<SqlSource> sources = parse(null, "insert into t1 (id) values (1)", null, DBVenderType.ORACLE);

		assertEquals(SQLCommandType.INSERT, sources.get(0).getCommand());
	}

	@Test
	void parseSplitsMultipleStatements() {
		List<SqlSource> sources = parse(null, "select 1 from dual; select 2 from dual;", null, DBVenderType.ORACLE);

		assertEquals(2, sources.size());
	}

	@Test
	void parseKeepsOriginalStatementText() {
		// 여러 문장이면 문장의 원본 구간(포맷하지 않음, 구분자 ; 제외)을 쓴다
		List<SqlSource> sources = parse(null, "select 'a;b' from t1; -- x;y\nselect id from t2", null, DBVenderType.MYSQL);

		assertEquals(2, sources.size());
		assertEquals("select 'a;b' from t1", sources.get(0).getQuery());
		assertEquals(SQLCommandType.SELECT, sources.get(1).getCommand());
		assertTrue(sources.get(1).getQuery().contains("select id from t2"));
	}

	@Test
	void parseDetectsCommands() {
		assertEquals(SQLCommandType.UPDATE, parse(null, "update t1 set a = 1", null, DBVenderType.MYSQL).get(0).getCommand());
		assertEquals(SQLCommandType.DELETE, parse(null, "delete from t1", null, DBVenderType.POSTGRESQL).get(0).getCommand());
		assertEquals(SQLCommandType.CREATE, parse(null, "create table t1 (id int)", null, DBVenderType.H2).get(0).getCommand());
		assertEquals(SQLCommandType.DROP, parse(null, "drop table t1", null, DBVenderType.ORACLE).get(0).getCommand());
		assertEquals(SQLCommandType.SELECT, parse(null, "with a as (select 1 x) select x from a", null, DBVenderType.POSTGRESQL).get(0).getCommand());
	}

	@Test
	void parseConvertsParameters() {
		List<SqlSource> sources = parse(null, "select * from t1 where id = #{id}", Map.of("id", "1"), DBVenderType.MYSQL);

		assertEquals(1, sources.size());
		assertEquals(SQLCommandType.SELECT, sources.get(0).getCommand());
		assertFalse(sources.get(0).getQuery().contains("#{id}"));
	}

	@Test
	void validDynamicSqlResultThrowsOnSyntaxError() {
		DynamicSqlException e = assertThrows(DynamicSqlException.class, () -> SQLParserUtils.validDynamicSqlResult(null, "select from where", null, DBVenderType.MYSQL));

		// 문법 오류는 cause 가 SqlParserException 이다
		assertInstanceOf(SqlParserException.class, e.getCause());
	}

	@Test
	void parseBindsResolvedValues() {
		List<SqlSource> sources = parse(null, "select * from t1 where id = #{id} and name = #{name,dataType=VARCHAR}",
				Map.of("id", "1", "name", "kim"), DBVenderType.MYSQL);

		SqlSource source = sources.get(0);
		assertEquals("select * from t1 where id = ? and name = ?", source.getQuery());
		assertEquals(2, source.getParamList().size());
		assertEquals("id", source.getParamList().get(0).getProperty());
		assertEquals("1", source.getParamList().get(0).getValue());
		assertNull(source.getParamList().get(0).getDataType());
		assertNotNull(source.getParamList().get(1).getDataType());
	}

	@Test
	void parseSplitsParametersPerStatement() {
		List<SqlSource> sources = parse(null, "select * from t1 where id = #{id}; update t1 set a = #{a} where id = #{id}",
				Map.of("id", "1", "a", "x"), DBVenderType.MYSQL);

		assertEquals(2, sources.size());
		assertEquals(1, sources.get(0).getParamList().size());
		assertEquals(2, sources.get(1).getParamList().size());
		assertEquals("a", sources.get(1).getParamList().get(0).getProperty());
		assertEquals("x", sources.get(1).getParamList().get(0).getValue());
		assertEquals("select * from t1 where id = ?", sources.get(0).getQuery());
	}

	@Test
	void parseRendersDynamicSql() {
		String sql = "select * from t1 {{where}}{{if name != null}}name = #{name}{{/if}}{{/where}}";

		SqlSource withName = parse("dynamic.where", sql, Map.of("name", "kim"), DBVenderType.MYSQL).get(0);
		assertEquals(1, withName.getParamList().size());
		assertTrue(withName.getQuery().toLowerCase().contains("where"));

		// 같은 sqlId(캐시)라도 파라미터에 따라 다시 렌더링한다
		SqlSource withoutName = parse("dynamic.where", sql, java.util.Collections.singletonMap("name", null), DBVenderType.MYSQL).get(0);
		assertNull(withoutName.getParamList());
		assertFalse(withoutName.getQuery().toLowerCase().contains("where"));
	}

	@Test
	void validDynamicSqlResultRejectsMissingParameter() {
		assertThrows(DynamicSqlException.class, () -> SQLParserUtils.validDynamicSqlResult(null, "select * from t1 where id = #{id}", null, DBVenderType.MYSQL));
	}

	@Test
	void parseResponseResultReturnsParsedList() {
		ResponseResult<ListResponse<SqlSource>> result = SQLParserUtils.parseResponseResult(null, "select * from t1 where id = #{id}", Map.of("id", "1"), DBVenderType.MYSQL);

		assertNull(result.getHeader().getResultMessage());
		assertEquals(1, result.getBody().getList().size());
		assertEquals("select * from t1 where id = ?", result.getBody().getList().get(0).getQuery());
	}

	@Test
	void parseResponseResultFallsBackToDefaultSource() {
		// 문법 오류면 파싱을 건너뛴 기본 SqlSource(extractUnparsed)로 대체한다
		ResponseResult<ListResponse<SqlSource>> result = SQLParserUtils.parseResponseResult(null, "select from where id = #{id}", Map.of("id", "1"), DBVenderType.MYSQL);

		assertEquals(1, result.getBody().getList().size());

		SqlSource source = result.getBody().getList().get(0);
		assertEquals(SQLCommandType.OTHER, source.getCommand());
		assertEquals("select from where id = ?", source.getQuery());
		assertEquals(1, source.getParamList().size());
	}

	@Test
	void getSqlSourceReturnsFirstStatement() {
		assertEquals(SQLCommandType.SELECT, SQLParserUtils.getSqlSource(null, "select 1 from dual; select 2 from dual", null, DBVenderType.ORACLE).getCommand());
	}

	@Test
	void getSqlSourceThrowsOnSyntaxError() {
		// 기본 SqlSource 로 대체하지 않고 예외를 던진다(대체는 parseResponseResult 가 한다)
		assertThrows(DynamicSqlException.class, () -> SQLParserUtils.getSqlSource(null, "select from where", null, DBVenderType.ORACLE));
	}

	@Test
	void validDynamicSqlResultReturnsStatements() {
		DynamicSqlResult result = SQLParserUtils.validDynamicSqlResult(null, "select 1 from dual; select 2 from dual", null, DBVenderType.ORACLE);

		assertEquals(2, result.statements().size());
		assertThrows(DynamicSqlException.class, () -> SQLParserUtils.validDynamicSqlResult(null, "select from where", null, DBVenderType.ORACLE));
	}

	@Test
	void parseResponseResultReturnsMissingParameterCode() {
		// 값 없는 파라미터는 예외를 던지지 않고 EC_SQL_MISSING_PARAMETER 코드 + 오류 metadata 로 돌려준다(SqlDataExtractor 가 이 코드로 분기한다)
		String sql = "select * from t1 where id = #{id}";
		ResponseResult<ListResponse<SqlSource>> result = SQLParserUtils.parseResponseResult(null, sql, null, DBVenderType.MYSQL);

		assertEquals(VarsqlAppCode.EC_SQL_MISSING_PARAMETER, result.getHeader().getResultCode());
		Map<?, ?> metadata = assertInstanceOf(Map.class, result.getBody().getMetadata());
		assertEquals(DynamicSqlException.Type.MISSING_PARAMETER.name(), metadata.get("type"));
		// body 는 원문 SQL 로 만든 기본 SqlSource 로 대체된다
		assertEquals(sql, result.getBody().getList().get(0).getQuery());
	}

	@Test
	void getDialectResolvesVendor() {
		assertEquals(SqlDialectType.ORACLE, SQLParserUtils.getDialect(DBVenderType.ORACLE));
		assertEquals(SqlDialectType.ORACLE, SQLParserUtils.getDialect(DBVenderType.TIBERO));
		assertEquals(SqlDialectType.STANDARD, SQLParserUtils.getDialect(DBVenderType.OTHER));
	}

	@Test
	void appSqlFunctionsAreCallableFromTemplate() {
		SqlSource source = parse(null, "insert into t1(id, reg_dt, reg_dttm) values ({{@fn:uuid()}}, {{@fn:currentDate()}}, {{@fn:currentDateTime()}})", null, DBVenderType.MYSQL).get(0);

		assertEquals("insert into t1(id, reg_dt, reg_dttm) values (?, ?, ?)", source.getQuery());
		assertEquals(3, source.getParamList().size());
		assertFalse(String.valueOf(source.getParamList().get(0).getValue()).isBlank());
	}
}
