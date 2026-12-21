package com.varsql.core.sql.util;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.constants.CodeEnumValue;
import com.daracl.sql.dynamic.DefaultDynamicSqlUtil;
import com.daracl.sql.dynamic.DynamicSqlException;
import com.daracl.sql.dynamic.DynamicSqlParameter;
import com.daracl.sql.dynamic.DynamicSqlResult;
import com.daracl.sql.dynamic.DynamicSqlUtil;
import com.daracl.sql.dynamic.FunctionSpec;
import com.daracl.sql.dynamic.function.DynamicSqlFunctionRegistry;
import com.daracl.sql.parser.ast.SqlStatement;
import com.daracl.sql.parser.dialect.SqlDialectType;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.exception.utils.ExceptionMetadataConverter;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.function.VarsqlSqlFunctions;
import com.varsql.core.sql.mapping.ParameterMapping;
import com.varsql.core.sql.type.SQLCommandType;

/**
 * SQL 문장 분리 / 명령 판별 / 파라미터 변환.
 *
 * <ul>
 *   <li>동적 SQL 렌더링, 문장 분리, 명령 판별 : daracl-sql-parser(com.daracl.sql.dynamic.DynamicSqlUtil, com.daracl.sql.parser)</li>
 *   <li>포맷은 VarsqlFormatterUtil(daracl-sql-formatter SqlFormatter)이 한다</li>
 * </ul>
 */
public final class SQLParserUtils {

	private static final Logger log = LoggerFactory.getLogger(SQLParserUtils.class);

	/** {{@fn:이름(인수)}} 로 호출하는 함수(@DynamicSqlFunction). 동적 SQL 밖(사용자 동기화 값 변환 등)에서도 같은 함수를 쓴다 */
	private static final DynamicSqlFunctionRegistry FUNCTIONS = createFunctionRegistry();

	/** 동적 SQL 렌더링 + 파싱(컴파일 결과는 sqlId 로 캐시) */
	private static final DynamicSqlUtil DYNAMIC_SQL = new DefaultDynamicSqlUtil(FUNCTIONS);

	private SQLParserUtils() {}

	/** 등록된 함수 목록(이름, 인수 타입, 반환 타입) */
	public static List<FunctionSpec> functionSpecs() {
		return FUNCTIONS.functions();
	}

	/** 등록된 함수인지 */
	public static boolean containsFunction(String name) {
		return FUNCTIONS.contains(name);
	}

	/**
	 * 동적 SQL 템플릿({{@fn:이름(인수)}}, #{이름} 등)을 SQL 파싱 없이 렌더링한다. 값은 바인딩 값(?)과 parameters 로 나온다.
	 *
	 * @param cacheId 컴파일 결과 캐시 키. 없으면(null) 캐시하지 않는다.
	 */
	public static DynamicSqlResult renderTemplate(String cacheId, String template, Map<String, Object> param) {
		return DYNAMIC_SQL.extractUnparsed(cacheId, null, template, param);
	}

	/** {{@fn:이름(인수)}} 로 호출할 함수 등록 */
	private static DynamicSqlFunctionRegistry createFunctionRegistry() {
		DynamicSqlFunctionRegistry registry = new DynamicSqlFunctionRegistry();
		registry.register(new VarsqlSqlFunctions());
		return registry;
	}

	/**
	 * sql 을 분리해 목록(body.list)으로 돌려준다. 분리에 실패하면 기본 SqlSource 목록과 오류 메시지(header.resultMessage)를 담는다.
	 *
	 * @param sqlId SQL 식별자(데이터 소스 ID 등). 있으면 동적 SQL 컴파일 결과를 캐시한다. 없으면(null) 캐시하지 않는다.
	 */
	public static ResponseResult<ListResponse<SqlSource>> parseResponseResult(String sqlId, String sql, Map<String,?> param, DBVenderType dbType) {
		try{
			return ResponseResult.list(getSqlSourceList(sqlId, sql, param, dbType));
		}catch(Exception e){
			ListResponse<SqlSource>  listResponse = ListResponse.of(getDefaultSqlSourceList(sql, param, dbType));
			
			CodeEnumValue errorCode = VarsqlAppCode.EC_SQL_SQL_SYNTAX;
			if(e instanceof DynamicSqlException) {
				DynamicSqlException dse = ((DynamicSqlException)e);
				
				listResponse.setMetadata(ExceptionMetadataConverter.dynamicSqlException(dse));
				
				if(DynamicSqlException.Type.MISSING_PARAMETER.equals(dse.getType())) {
					errorCode = VarsqlAppCode.EC_SQL_MISSING_PARAMETER;
				}
			}
			
			log.error("parse : {} ",e.getMessage());
			return ResponseResult.of(ResponseHeader.builder().resultCode(errorCode).resultMessage(e.getMessage()).build(),
					listResponse);
		}
	}

	/**
	 * 첫 번째 문장의 SqlSource. 파싱 / 렌더링에 실패하면 DynamicSqlException 을 던진다(기본 SqlSource 로 대체하지 않는다).
	 *
	 * @param cacheId SQL 식별자. 있으면 동적 SQL 컴파일 결과를 캐시한다. 없으면(null) 캐시하지 않는다.
	 */
	public static SqlSource getSqlSource(String cacheId, String sql, Map<String, ?> param, DBVenderType dbType) {
		return getSqlSourceList(cacheId, sql, param, dbType).get(0);
	}

	/**
	 * SQL 검증용. 렌더링 + 파싱 결과(문장 목록 포함)를 그대로 돌려준다. 오류는 DynamicSqlException 으로 던진다.
	 *
	 * @param cacheId SQL 식별자. 있으면 동적 SQL 컴파일 결과를 캐시한다. 없으면(null) 캐시하지 않는다.
	 */
	public static DynamicSqlResult validDynamicSqlResult(String cacheId, String sql, Map<String, ?> param, DBVenderType dbType) {
		return extractDynamicSql(cacheId, sql, param, dbType);
	}

	/**
	 * SQL 템플릿이 참조하는 최상위 파라미터 이름(#{} 와 {{if}} / {{when}} / {{foreach}} 의 조건식 변수, 렌더링하지 않는다).
	 * foreach 항목 / bind 변수는 제외한다. 템플릿 문법 오류면 DynamicSqlException 을 던진다.
	 */
	public static java.util.Set<String> parameterNames(String sql) {
		return DYNAMIC_SQL.parameterNames(null, sql);
	}

	/**
	 * SQL 을 DynamicSqlUtil 로 렌더링 / 파싱해 문장 단위로 나누고 명령 / 파라미터를 채운다.
	 *
	 * <ul>
	 *   <li>#{name} 은 ? 로 바뀌고 값은 요청 파라미터로 확정해 ParameterMapping 에 담는다(foreach 항목 포함).
	 *       {{if}} / {{where}} / {{foreach}} 같은 동적 SQL 을 쓸 수 있다.</li>
	 *   <li>한 문장이면 렌더링한 SQL 전체, 여러 문장이면 문장별 SQL(구분자 ; 제외)을 쓴다. 문장 밖 공백은 정규화된다.</li>
	 *   <li>${} / #{fn=...} / 문자열·주석 안의 #{} / 값이 없는 파라미터는 DynamicSqlUtil 이 허용하지 않아 예외를 던진다
	 *       (parseResponseResult 는 기본 SqlSource 로 대체하고, getSqlSourceList / getSqlSource 는 예외를 그대로 던진다).</li>
	 *   <li>sqlId 가 있으면 sqlId 로 컴파일 결과를 캐시한다(SQL 이 바뀌면 다시 컴파일). 없으면 캐시하지 않는다.</li>
	 * </ul>
	 * 문법 오류 / 렌더링 오류는 com.daracl.sql.dynamic.DynamicSqlException(RuntimeException)을 던진다(문법 오류는 cause 가 SqlParserException).
	 */
	private static List<SqlSource> getSqlSourceList(String sqlId, String sql, Map<String, ?> param, DBVenderType dbType) {
		List<SqlSource> queries = new LinkedList<SqlSource>();

		DynamicSqlResult result = extractDynamicSql(sqlId, sql, param, dbType);

		List<SqlStatement> statements = result.statements();
		List<DynamicSqlParameter> parameters = result.parameters();

		// 파라미터는 SQL 전체의 ? 순서대로 나온다 : 문장별 ? 개수만큼 나눠 담는다
		int parameterIdx = 0;
		for(SqlStatement statement : statements){
			int parameterCnt = statement.getParameters() == null ? 0 : statement.getParameters().size();
			int endIdx = Math.min(parameterIdx + parameterCnt, parameters.size());

			String tmpQuery = statements.size() == 1 ? result.sql() : statement.getSql();
			queries.add(getSqlSourceBean(statement, tmpQuery, parameters.subList(parameterIdx, endIdx), param, dbType));

			parameterIdx = endIdx;
		}

		return queries;
	}

	/**
	 * 동적 SQL 렌더링 + 파싱 결과(렌더링한 sql, 파라미터, 파싱한 문장 목록). param 이 null 이면 파라미터가 없는 것으로 본다.
	 * sqlId 가 null 이면 캐시하지 않는다.
	 */
	private static DynamicSqlResult extractDynamicSql(String sqlId, String sql, Map<String, ?> param, DBVenderType dbType) {
		Map<String, Object> dynamicParam = new HashMap<String, Object>();
		if(param != null) {
			dynamicParam.putAll(param);
		}

		return DYNAMIC_SQL.extract(sqlId, getDialectName(dbType), sql, dynamicParam);
	}

	private static SqlSource getSqlSourceBean(SqlStatement statement, String tmpQuery, List<DynamicSqlParameter> parameters, Map<String, ?> param, DBVenderType dbType) {

		SqlSource sqlSource = new SqlSource();
		sqlSource.setOrginSqlParam(param);

		// 명령 이름은 SQLCommandType 이름과 같다(없는 이름이면 OTHER)
		sqlSource.setCommand(SQLCommandType.getSQLCommandType(com.daracl.sql.parser.util.SqlParserUtils.getCommandName(statement)));

		sqlSource.setQuery(MetaControlFactory.getDbInstanceFactory(dbType).getCommandTypeFactory().getCommandType(sqlSource.getCommand()).checkSql(tmpQuery));

		if(!parameters.isEmpty()) {
			List<ParameterMapping> paramList = new ArrayList<ParameterMapping>(parameters.size());
			for(DynamicSqlParameter parameter : parameters) {
				paramList.add(ParameterMapping.of(dbType, parameter));
			}
			sqlSource.setParamList(paramList);
		}
		return sqlSource;
	}

	/**
	 * DBVenderType -> daracl-sql-parser 문법(dialect). mysql / mariadb / oracle(tibero) / postgresql / sqlserver(sybase) / h2,
	 * 그 밖(db2, derby, hsqldb, cubrid, other)은 STANDARD
	 */
	public static SqlDialectType getDialect(DBVenderType dbType) {
		return SqlDialectType.of(getDialectName(dbType));
	}

	/** DBVenderType -> DynamicSqlUtil 에 넘기는 문법 이름(TVH_DBTYPE.DB_TYPE_NAME). 없으면 null(STANDARD) */
	public static String getDialectName(DBVenderType dbType) {
		return dbType == null ? null : dbType.getDbVenderName();
	}

	/** 파싱하지 못한 SQL 을 OTHER 명령 하나로 담는다. 렌더링(파라미터 치환)만 시도하고, 실패하면 원문 그대로 담는다 */
	public static List<SqlSource> getDefaultSqlSourceList(String query, Map<String, ?> param, DBVenderType dbType) {
		SqlSource sqlSource = new SqlSource();
		sqlSource.setCommand(SQLCommandType.OTHER);
		sqlSource.setOrginSqlParam(param);

		String renderedQuery = query;
		List<DynamicSqlParameter> parameters = null;

		try {
			Map<String, Object> dynamicParam = new HashMap<String, Object>();
			if(param != null) {
				dynamicParam.putAll(param);
			}

			DynamicSqlResult result = DYNAMIC_SQL.extractUnparsed(null, getDialectName(dbType), query, dynamicParam);
			renderedQuery = result.sql();
			parameters = result.parameters();
		}catch(Exception e) {
			log.error("default sql source render : {}", e.getMessage());
		}

		sqlSource.setQuery(MetaControlFactory.getDbInstanceFactory(dbType).getCommandTypeFactory().getCommandType(sqlSource.getCommand()).checkSql(renderedQuery));

		if(parameters != null && !parameters.isEmpty()) {
			List<ParameterMapping> paramList = new ArrayList<ParameterMapping>(parameters.size());
			for(DynamicSqlParameter parameter : parameters) {
				paramList.add(ParameterMapping.of(dbType, parameter));
			}
			sqlSource.setParamList(paramList);
		}

		List<SqlSource> queries = new LinkedList<SqlSource>();
		queries.add(sqlSource);

		return queries;
	}
}