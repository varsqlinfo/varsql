package com.varsql.core.sql.builder;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.util.SQLParserUtils;

/**
 * SQL 을 실행 단위(SqlSource)로 나눈다. 실제 처리는 SQLParserUtils(daracl-sql-parser DynamicSqlUtil)가 한다.
 *
 * <ul>
 *   <li>#{이름} 은 ? 로 바꾸고 값은 파라미터에서 찾는다. {{if}} / {{where}} / {{foreach}} 같은 동적 SQL, {{@fn:uuid()}} 함수를 쓸 수 있다.</li>
 *   <li>${이름} 문자 치환, 문자열 / 주석 안의 #{} 는 쓸 수 없다(오류).</li>
 *   <li>예전 druid + varsql-token-converter 처리를 대신한다. 호출하는 쪽(실행기, 작업)은 그대로 이 클래스를 쓴다.</li>
 * </ul>
 */
public class SqlSourceBuilder {
	private static final Logger log = LoggerFactory.getLogger(SqlSourceBuilder.class);

	private SqlSourceBuilder(){}

	public static List<SqlSource> parse(String query) {
		return parse(query, new HashMap<String, String>());
	}

	public static List<SqlSource> parse(String query, Map<String, ?> param) {
		return parse(query, param, DBVenderType.OTHER);
	}

	/** 문장 목록. 나누지 못하면 SQL 전체를 OTHER 문장 하나로 돌려준다 */
	public static List<SqlSource> parse(String query, Map<String, ?> param, DBVenderType dbType) {
		return parseResponseResult(query, param, dbType).getBody().getList();
	}

	/**
	 * 문장 목록(body.list). 실패하면 기본 SqlSource 목록과 오류 코드 / 메시지(header), 오류 정보(body.metadata)를 담는다.
	 * 파라미터 값이 없으면 resultCode 가 EC_SQL_MISSING_PARAMETER 다.
	 */
	public static ResponseResult<ListResponse<SqlSource>> parseResponseResult(String query, Map<String, ?> param, DBVenderType dbType) {
		return SQLParserUtils.parseResponseResult(null, query, param, dbType);
	}

	public static SqlSource getSqlSource(String sql) {
		return getSqlSource(sql, new HashMap<String, String>());
	}

	public static SqlSource getSqlSource(String sql, Map<String, ?> param) {
		return getSqlSource(sql, param, DBVenderType.OTHER);
	}

	/** 첫 문장. 나누지 못하면 SQL 전체를 OTHER 문장으로 돌려준다(예전 동작) */
	public static SqlSource getSqlSource(String sql, Map<String, ?> param, DBVenderType dbType) {
		try{
			return SQLParserUtils.getSqlSource(null, sql, param, dbType);
		}catch(Exception e){
			log.error("dbType : {}, parse {}", dbType, e.getMessage());
			return SQLParserUtils.getDefaultSqlSourceList(sql, param, dbType).get(0);
		}
	}
}
