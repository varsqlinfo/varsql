package com.varsql.core.exception;

import com.varsql.core.common.code.VarsqlAppCode;

/**
 * -----------------------------------------------------------------------------
 * @desc		: SQL 바인딩 파라미터 값을 dataType(#{name,dataType=...})에 맞는 자바 타입으로 바꾸지 못함.
 *
 * <ul>
 *   <li>파라미터 이름(ParameterMapping.property), jdbcType, 기대 형식, 받은 값(최대 {@link #MAX_VALUE_LENGTH}자)을 담는다.</li>
 *   <li>메시지에 파라미터 이름, 타입, 기대 형식, 받은 값을 담아 SQL 실행 결과 메시지로 보여 준다.</li>
 * </ul>
 * @author		: ytkim
 *-----------------------------------------------------------------------------
 */
public class SqlParameterConvertException extends VarsqlRuntimeException {

	private static final long serialVersionUID = 1L;

	/** 다국어 메시지 코드 */
	public static final String MESSAGE_CODE = "dataSource.sql.error.paramType";

	/** 오류 메시지에 넣는 받은 값의 최대 길이 */
	public static final int MAX_VALUE_LENGTH = 50;

	private final String paramName;
	private final String jdbcType;
	private final String expectedFormat;
	private final String value;

	public SqlParameterConvertException(String paramName, String jdbcType, String expectedFormat, Object value) {
		this(paramName, jdbcType, expectedFormat, value, null);
	}

	public SqlParameterConvertException(String paramName, String jdbcType, String expectedFormat, Object value, Throwable cause) {
		this(paramName, jdbcType, expectedFormat, truncate(value), cause);
	}

	private SqlParameterConvertException(String paramName, String jdbcType, String expectedFormat, String value, Throwable cause) {
		super(VarsqlAppCode.EC_SQL_PARAM_CONVERT,
				String.format("parameter [%s] can not be converted to %s. expected format : %s, value : %s", paramName, jdbcType, expectedFormat, value),
				cause);
		this.paramName = paramName;
		this.jdbcType = jdbcType;
		this.expectedFormat = expectedFormat;
		this.value = value;
	}

	/** 받은 값을 문자열로 바꿔 최대 MAX_VALUE_LENGTH 자로 자른다 */
	private static String truncate(Object value) {
		if (value == null) {
			return null;
		}
		String str = value instanceof byte[] bytes ? "byte[" + bytes.length + "]" : String.valueOf(value);
		return str.length() > MAX_VALUE_LENGTH ? str.substring(0, MAX_VALUE_LENGTH) + "..." : str;
	}

	public String getParamName() {
		return paramName;
	}

	public String getJdbcType() {
		return jdbcType;
	}

	public String getExpectedFormat() {
		return expectedFormat;
	}

	/** 받은 값(최대 MAX_VALUE_LENGTH 자) */
	public String getValue() {
		return value;
	}
}
