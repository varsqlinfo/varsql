package com.varsql.core.sql.type;

import java.io.InputStream;
import java.math.BigDecimal;
import java.sql.Blob;
import java.sql.CallableStatement;
import java.sql.Clob;
import java.sql.Date;
import java.sql.NClob;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Time;
import java.sql.Timestamp;
import java.sql.Types;
import java.util.HashMap;
import java.util.Map;

import com.varsql.core.db.DBVenderType;
import com.daracl.common.utils.StringUtils;

public enum SQLDataType {
	ARRAY(Types.ARRAY, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setArray(parameterIndex, (java.sql.Array)obj);
		}
	}),
	BIT(Types.BIT, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setBoolean(parameterIndex, (Boolean) obj);
		}
	}),
	TINYINT(Types.TINYINT, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setInt(parameterIndex, (Integer) obj);
		}
	}),
	SMALLINT(Types.SMALLINT, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setShort(parameterIndex, (Short) obj);
		}
	}),
	INTEGER(Types.INTEGER, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setInt(parameterIndex, (Integer) obj);
		}
	}),
	BIGINT(Types.BIGINT, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setLong(parameterIndex, (Long) obj);
		}
	}),
	FLOAT(Types.FLOAT, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setFloat(parameterIndex, (Float) obj);
		}
	}),
	REAL(Types.REAL, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setFloat(parameterIndex, (Float) obj);
		}
	}),
	DOUBLE(Types.DOUBLE, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setDouble(parameterIndex, (Double) obj);
		}
	}),
	NUMERIC(Types.NUMERIC, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setBigDecimal(parameterIndex, (BigDecimal) obj);
		}
	}),
	DECIMAL(Types.DECIMAL, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setBigDecimal(parameterIndex, (BigDecimal) obj);
		}
	}),
	CHAR(Types.CHAR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setString(parameterIndex, (String) obj);
		}
	}),
	VARCHAR(Types.VARCHAR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setString(parameterIndex, (String) obj);
		}
	}),
	LONGVARCHAR(Types.LONGVARCHAR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setString(parameterIndex, (String) obj);
		}
	}),
	DATE(Types.DATE, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setDate(parameterIndex, (Date) obj);
		}
	}),
	TIME(Types.TIME, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setTime(parameterIndex, (Time) obj);
		}
	}),
	TIMESTAMP(Types.TIMESTAMP, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setTimestamp(parameterIndex, (Timestamp) obj);
		}
	}),
	BINARY(Types.BINARY, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			setBinary(pstmt, parameterIndex, obj);
		}
	}),
	VARBINARY(Types.VARBINARY, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			setBinary(pstmt, parameterIndex, obj);
		}
	}),
	LONGVARBINARY(Types.LONGVARBINARY, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			setBinary(pstmt, parameterIndex, obj);
		}
	}),
	NULL(Types.NULL, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setNull(parameterIndex, Types.NULL);
		}
	}),
	BLOB(Types.BLOB, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setBlob(parameterIndex, (Blob)obj);
		}
	}),
	CLOB(Types.CLOB, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setClob(parameterIndex, (Clob)obj);
		}
	}),
	BOOLEAN(Types.BOOLEAN, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setBoolean(parameterIndex, (Boolean)obj);
		}
	}),
	NVARCHAR(Types.NVARCHAR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setNString(parameterIndex, (String)obj);
		}
	}),
	NCHAR(Types.NCHAR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setNString(parameterIndex, (String)obj);
		}
	}),
	NCLOB(Types.NCLOB, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setNClob(parameterIndex, (NClob)obj);
		}
	}),
	JAVA_OBJECT(Types.JAVA_OBJECT),
	LONGNVARCHAR(Types.LONGNVARCHAR),
	SQLXML(Types.SQLXML, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setSQLXML(parameterIndex, (java.sql.SQLXML)obj);
		}
	}),
	OTHER(Types.OTHER, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setObject(parameterIndex, obj);
		}
	}),
	OBJECT(99999, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
			pstmt.setObject(parameterIndex, obj);
		}
	}),
	CURSOR(Types.REF_CURSOR, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {

		}
	}),
	ORACLE_CURSOR(-10, new StatementHandler() {
		public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {

		}
	});

	private int TYPE_CODE;
	private String typeName;
	private StatementHandler statementHandler;

	private final static Map<String, SQLDataType> allTypeInfo = new HashMap<String, SQLDataType>();

	static {
		for (SQLDataType type : SQLDataType.values()) {
			allTypeInfo.put(type.name(), type);
		}
	}

	private SQLDataType(int code) {
		this(code,new StatementHandler(){
			public void setPreparedParameter(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
				pstmt.setObject(parameterIndex, obj);
			}
		});
	}

	private SQLDataType(int code, StatementHandler statementHandler) {
		this(code, statementHandler, "");
	}

	private SQLDataType(int code, StatementHandler statementHandler, String typeName) {
		this.TYPE_CODE = code;
		this.statementHandler = statementHandler;
		this.typeName = typeName;
	}

	public static SQLDataType getCode(String jdbcCode) {
		if(allTypeInfo.containsKey(jdbcCode)) {
			return allTypeInfo.get(jdbcCode);
		}else {
			return SQLDataType.OBJECT;
		}
	}

	/** java.sql.Types 타입 코드 */
	public int getTypeCode() {
		return TYPE_CODE;
	}

	/** {@link #setParameter(PreparedStatement, int, Object, String)} (파라미터 이름 없음) */
	public void setParameter(PreparedStatement pstmt,int parameterIndex, Object obj) throws SQLException {
		setParameter(pstmt, parameterIndex, obj, null);
	}

	/**
	 * 값을 이 타입에 맞게 바꿔({@link SQLValueConverter}) 바인딩한다.
	 * 예전에는 화면에서 받은 문자열을 (int) 등으로 바로 바꿔 #{id,dataType=INTEGER} 같은 파라미터가 ClassCastException 으로 실패했다.
	 * 변환한 값이 null 이면 setNull(TYPE_CODE) 로 바인딩한다(JDBC 타입 코드가 없는 OBJECT / OTHER / CURSOR 류는 핸들러로 바인딩).
	 *
	 * @param paramName 파라미터 이름(변환 오류 메시지용)
	 * @throws com.varsql.core.exception.SqlParameterConvertException 변환 실패
	 */
	public void setParameter(PreparedStatement pstmt,int parameterIndex, Object obj, String paramName) throws SQLException {
		Object value = SQLValueConverter.convert(this, obj, paramName);

		if (value == null && isSetNullType()) {
			pstmt.setNull(parameterIndex, this.TYPE_CODE);
			return;
		}
		this.statementHandler.setPreparedParameter(pstmt, parameterIndex, value);
	}

	/** null 값을 setNull(TYPE_CODE) 로 바인딩하는 타입 */
	private boolean isSetNullType() {
		return switch (this) {
			case OBJECT, OTHER, CURSOR, ORACLE_CURSOR -> false;
			default -> true;
		};
	}

	/** byte[] 는 setBytes, InputStream 은 setBinaryStream */
	private static void setBinary(PreparedStatement pstmt, int parameterIndex, Object obj) throws SQLException {
		if (obj instanceof byte[] bytes) {
			pstmt.setBytes(parameterIndex, bytes);
		} else {
			pstmt.setBinaryStream(parameterIndex, (InputStream) obj);
		}
	}

	public void setOutParameter(CallableStatement pstmt,int parameterIndex) throws SQLException {
		this.statementHandler.setOutParameter(pstmt, parameterIndex, this.TYPE_CODE, this.typeName);
	}

	public static SQLDataType getSQLDataType(DBVenderType dbType, String jdbcCode) {
		jdbcCode = jdbcCode.toUpperCase();
		if(allTypeInfo.containsKey(dbType.name()+"_"+jdbcCode)) {
			return allTypeInfo.get(dbType.name()+"_"+jdbcCode);
		}else if(allTypeInfo.containsKey(jdbcCode)){
			return allTypeInfo.get(jdbcCode.toUpperCase());
		}else {
			return SQLDataType.OBJECT;
		}
	}
}

interface StatementHandler{
	void setPreparedParameter(PreparedStatement stmt, int parameterIndex, Object obj) throws SQLException;

	default void setOutParameter(CallableStatement stmt, int parameterIndex, int sqlType, String typeName) throws SQLException{
		if(StringUtils.isBlank(typeName)) {
			stmt.registerOutParameter(parameterIndex, sqlType);
		}else {
			stmt.registerOutParameter(parameterIndex, sqlType, typeName);
		}

	};
}