package com.varsql.core.sql.format;

import com.varsql.core.common.constants.BlankConstants;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.utils.StringUtils;
import com.daracl.sql.formatter.DynamicSqlFormatter;
import com.daracl.sql.formatter.SqlFormatter;
import com.daracl.sql.formatter.api.ErrorPolicy;
import com.daracl.sql.formatter.api.SqlDialectIds;
import com.daracl.sql.formatter.api.SqlFormatOptions;

/**
 *
 * @작성자 	 : ytkim
 * @Date	 : 2013. 12. 20.
 * @프로그램설명: sql formatter을 하기 위한 것
 * @변경이력	:
 */
public final class VarsqlFormatterUtil {

	private VarsqlFormatterUtil(){};

	public static String format(String sql, DBVenderType dbType){
		return formatResponseResult(sql, dbType).getBody().getItem();
	}

	/** 사용자 포맷 설정(설정 > SQL 포맷 설정)을 적용한 포맷 */
	public static String format(String sql, DBVenderType dbType, VarsqlFormatOption option){
		return formatResponseResult(sql, dbType, option).getBody().getItem();
	}

	/**
	 * format 한 sql 을 body.item 으로 돌려준다. SqlFormatter(daracl-sql-formatter) format 에 실패하면
	 * varsql formatter 결과와 오류 메시지(header.resultMessage)를 담는다.
	 */
	public static ResponseResult<ItemResponse<String>> formatResponseResult(String sql, DBVenderType dbType){
		return formatResponseResult(sql, dbType, null);
	}

	/** option 이 null 이면 포맷터 기본값 */
	public static ResponseResult<ItemResponse<String>> formatResponseResult(String sql, DBVenderType dbType, VarsqlFormatOption option){
		VarsqlFormatOption formatOption = option == null ? VarsqlFormatOption.defaults() : option;
		String errorMessage = null;

		String resultSql = "";

		try{
			resultSql = DynamicSqlFormatter.format(sql, formatOption.applyTo(SqlFormatOptions.builder().dialect(getFormatDialect(dbType))).build());
		}catch(Exception e){
			resultSql = DynamicSqlFormatter.format(sql,
				    formatOption.applyTo(SqlFormatOptions.builder()
				        .dialect("h2"))
				        .errorPolicy(ErrorPolicy.RETURN_PARTIAL)
				        .build());
			
			errorMessage = e.getMessage();
		}

		//resultSql = Native2Ascii.asciiToNative(resultSql);
		return ResponseResult.of(ResponseHeader.builder().resultMessage(errorMessage).build(),
				ItemResponse.of(resultSql + BlankConstants.NEW_LINE));
	}

	/**
	 * DBVenderType -> SqlFormatter 방언. sybase 는 sqlserver(T-SQL),
	 * 방언이 없는 DB(db2, derby, hsqldb, other)는 SqlFormatter 기본 방언(mysql)을 쓴다
	 */
	private static String getFormatDialect(DBVenderType dbType) {
		if(dbType == null) {
			return SqlFormatOptions.DEFAULT_DIALECT;
		}

		switch (dbType) {
			case MYSQL: return SqlDialectIds.MYSQL;
			case MARIADB: return SqlDialectIds.MARIADB;
			case H2: return SqlDialectIds.H2;
			case POSTGRESQL: return SqlDialectIds.POSTGRESQL;
			case SQLSERVER:
			case SYBASE: return SqlDialectIds.SQLSERVER;
			case ORACLE: return SqlDialectIds.ORACLE;
			case TIBERO: return SqlDialectIds.TIBERO;
			case CUBRID: return SqlDialectIds.CUBRID;
			default: return SqlFormatOptions.DEFAULT_DIALECT;
		}
	}

	public static String ddlFormat(String sql, DBVenderType dbType){
		switch (dbType) {
			case TIBERO:
			case ORACLE:
				return sql;

			default:
				return sql;
		}

	}

	public static String addLastSemicolon(StringBuilder ddlStr, DDLCreateOption ddlOption) {
		return addLastSemicolon(ddlStr.toString(), ddlOption);
	}
	
	public static String addLastSemicolon(String ddl, DDLCreateOption ddlOption) {

		ddl = StringUtils.rTrim(ddl);

		if(!ddl.endsWith(";")) {
			if(ddlOption.isAddLastSemicolon()) {
				return ddl+";";
			}
		}
		return ddl;
	}
}
