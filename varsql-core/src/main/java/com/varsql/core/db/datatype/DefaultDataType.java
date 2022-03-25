package com.varsql.core.db.datatype;

import java.io.Reader;
import java.math.BigDecimal;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLXML;
import java.sql.Time;
import java.sql.Timestamp;
import java.sql.Types;
import java.util.HashMap;
import java.util.Map;

import com.varsql.core.db.datatype.handler.ResultSetHandler;
import com.varsql.core.db.datatype.handler.StatementHandler;
import com.varsql.core.db.util.VarsqlDateUtils;

public enum DefaultDataType implements DataType {
	
	BIT(Types.BIT, DBColumnMetaInfo.BIT, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.BIT, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getObject(columnIndex);
			}
		}
	),
	TINYINT(Types.TINYINT, DBColumnMetaInfo.INTEGER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.TINYINT, value)) return ;
				
				pstmt.setByte(parameterIndex, (Byte)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getByte(columnIndex);
			}
		}
	),
	SMALLINT(Types.SMALLINT, DBColumnMetaInfo.INTEGER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.SMALLINT, value)) return ;
				
				pstmt.setShort(parameterIndex, (short)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getShort(columnIndex);
			}
		}
	),
	INTEGER(Types.INTEGER, DBColumnMetaInfo.INTEGER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.INTEGER, value)) return ;
				
				pstmt.setInt(parameterIndex, (int)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getInt(columnIndex);
			}
		}
	),
	BIGINT(Types.BIGINT, DBColumnMetaInfo.INTEGER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.BIGINT, value)) return ;
				
				pstmt.setLong(parameterIndex, (long)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getLong(columnIndex);
			}
		}
	),
	FLOAT(Types.FLOAT, DBColumnMetaInfo.FLOAT, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.FLOAT, value)) return ;
				
				pstmt.setFloat(parameterIndex, (float)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getFloat(columnIndex);
			}
		}
	),
	REAL(Types.REAL, DBColumnMetaInfo.FLOAT, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.REAL, value)) return ;
				
				pstmt.setFloat(parameterIndex, (float)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getFloat(columnIndex);
			}
		}
	),
	DOUBLE(Types.DOUBLE, DBColumnMetaInfo.DOUBLE, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.DOUBLE, value)) return ;
				
				pstmt.setDouble(parameterIndex, (double)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getDouble(columnIndex);
			}
		}
	),
	NUMERIC(Types.NUMERIC, DBColumnMetaInfo.BIGDECIMAL, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.NUMERIC, value)) return ;
				
				pstmt.setBigDecimal(parameterIndex, (BigDecimal)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getBigDecimal(columnIndex);
			}
		}
	),
	DECIMAL(Types.DECIMAL, DBColumnMetaInfo.BIGDECIMAL, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.DECIMAL, value)) return ;
				
				pstmt.setBigDecimal(parameterIndex, (BigDecimal)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getBigDecimal(columnIndex);
			}
		}
	),
	CHAR(Types.CHAR, DBColumnMetaInfo.STRING, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.CHAR, value)) return ;
				
				pstmt.setString(parameterIndex, (String)value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getString(columnIndex);
			}
		}
	),
	VARCHAR(Types.VARCHAR, DBColumnMetaInfo.STRING, new StatementHandler() {
		public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
			if(setNullValue(pstmt, parameterIndex, Types.VARCHAR, value)) return ;
			
			pstmt.setString(parameterIndex, (String)value);
		}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getString(columnIndex);
			}
		}
	),
	LONGVARCHAR(Types.LONGVARCHAR, DBColumnMetaInfo.STRING, new StatementHandler() {
		public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
			if(setNullValue(pstmt, parameterIndex, Types.LONGVARCHAR, value)) return ;
		
			pstmt.setString(parameterIndex, (String)value);
		}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getString(columnIndex);
			}
		}
	),
	DATE(Types.DATE, DBColumnMetaInfo.DATE, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.DATE, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				Date val = rs.getDate(columnIndex);
				
				if(isNull(val)) return null;
				
				return VarsqlDateUtils.dateFormat(val);
			}
		}
	),
	TIME(Types.TIME, DBColumnMetaInfo.TIME, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.TIME, value)) return ;
				
				pstmt.setObject(parameterIndex,value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				Time val = rs.getTime(columnIndex);
				
				if(isNull(val)) return null;
				
				return VarsqlDateUtils.timeFormat(val);
			}
		}
	),
	TIMESTAMP(Types.TIMESTAMP, DBColumnMetaInfo.TIMESTAMP, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.TIMESTAMP, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				Timestamp val = rs.getTimestamp(columnIndex);
				
				if(isNull(val)) return null;
				
				return VarsqlDateUtils.timestampFormat(val);
			}
		}
	),
	BINARY(Types.BINARY, DBColumnMetaInfo.BINARY, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.BINARY, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				
				if(isNull(rs.getBinaryStream(columnIndex))) return null;
				
				return "BINARY";
			}
		}
	),
	VARBINARY(Types.VARBINARY, DBColumnMetaInfo.BINARY, BINARY.getStatementHandler(), BINARY.getResultSetHandler()),
	LONGVARBINARY(Types.LONGVARBINARY, DBColumnMetaInfo.BINARY, BINARY.getStatementHandler(), BINARY.getResultSetHandler()),
	
	OTHER(Types.OTHER, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.OTHER, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getObject(columnIndex);
			}
		}
	),
	JAVA_OBJECT(Types.JAVA_OBJECT, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.JAVA_OBJECT, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getObject(columnIndex);
			}
		}
	),
	DISTINCT(Types.DISTINCT, DBColumnMetaInfo.OTHER, null, null),
	STRUCT(Types.STRUCT, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.STRUCT, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getObject(columnIndex);
			}
		}
	),
	ARRAY(Types.ARRAY, DBColumnMetaInfo.ARRAY, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.ARRAY, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getArray(columnIndex);
			}
		}
	),
	BLOB(Types.BLOB, DBColumnMetaInfo.BLOB, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.BLOB, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				if(isNull(rs.getBlob(columnIndex))) return null;
				
				return "BLOB";
			}
		}
	),
	CLOB(Types.CLOB, DBColumnMetaInfo.CLOB, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.CLOB, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				try(Reader val = rs.getCharacterStream(columnIndex);){
					
					if(isNull(val)) return null;
					
					char[] buffer  = null;
					int byteRead=-1;
					StringBuffer output = new StringBuffer();
					
					buffer = new char[1024];
					while((byteRead=val.read(buffer,0,1024))!=-1){
						output.append(buffer,0,byteRead);
					}
					val.close();
					return output.toString();
				}catch(Exception e){
					return "Clob" +e.getMessage();
				}
			}
		}
	),
	REF(Types.REF, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.REF, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getRef(columnIndex);
			}
		}
	),
	DATALINK(Types.DATALINK, DBColumnMetaInfo.OTHER, null, null),
	BOOLEAN(Types.BOOLEAN, DBColumnMetaInfo.ARRAY, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.BOOLEAN, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getBoolean(columnIndex);
			}
		}
	),
	ROWID(Types.ROWID, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.ROWID, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getRowId(columnIndex);
			}
		}
	),
	NCHAR(Types.NCHAR, DBColumnMetaInfo.STRING, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.ROWID, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getNString(columnIndex);
			}
		}
	),
	NVARCHAR(Types.NVARCHAR, DBColumnMetaInfo.STRING, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.NVARCHAR, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getNString(columnIndex);
			}
		}
	),
	LONGNVARCHAR(Types.LONGNVARCHAR, DBColumnMetaInfo.ARRAY, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.LONGNVARCHAR, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				return rs.getNString(columnIndex);
			}
		}
	),
	NCLOB(Types.NCLOB, DBColumnMetaInfo.ARRAY, CLOB.getStatementHandler(), CLOB.getResultSetHandler()),
	SQLXML(Types.SQLXML, DBColumnMetaInfo.ARRAY, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.SQLXML, value)) return ;
				
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				SQLXML val  = rs.getSQLXML(columnIndex);
				
				if(isNull(val)) return null;
				
				return val.getString();
			}
		}
	),
	REF_CURSOR(Types.REF_CURSOR, DBColumnMetaInfo.OTHER, new StatementHandler() {
			public void setParameter(PreparedStatement pstmt, int parameterIndex, Object value) throws SQLException {
				if(setNullValue(pstmt, parameterIndex, Types.REF_CURSOR, value)) return ;
				pstmt.setObject(parameterIndex, value);
			}
		}, new ResultSetHandler() {
			public Object getValue(ResultSet rs, int columnIndex) throws SQLException {
				
				return rs.getObject(columnIndex);
			}
		}
	),
	TIME_WITH_TIMEZONE(Types.TIME_WITH_TIMEZONE, DBColumnMetaInfo.OTHER, null, null),
	TIMESTAMP_WITH_TIMEZONE(Types.TIMESTAMP_WITH_TIMEZONE, DBColumnMetaInfo.OTHER, null, null);
	
	private int typeCode;
	private DBColumnMetaInfo jdbcDataTypeMetaInfo;
	private StatementHandler statementHandler;
	private ResultSetHandler resultSetHandler;

	private final static Map<Integer, DefaultDataType> allTypeInfo = new HashMap<Integer, DefaultDataType>();

	static {
		for (DefaultDataType type : DefaultDataType.values()) {
			allTypeInfo.put(type.typeCode, type);
		}
	}

	private DefaultDataType(int code, DBColumnMetaInfo jdbcDataTypeMetaInfo, StatementHandler statementHandler, ResultSetHandler resultSetHandler) {
		this.typeCode = code;
		this.jdbcDataTypeMetaInfo = jdbcDataTypeMetaInfo;
		this.statementHandler = statementHandler;
		this.resultSetHandler = resultSetHandler;
	}

	@Override
	public int getTypeCode() {
		return this.typeCode;
	}

	@Override
	public String getTypeName() {
		return this.name();
	}

	@Override
	public DBColumnMetaInfo getJDBCDataTypeMetaInfo() {
		return this.jdbcDataTypeMetaInfo;
	}

	@Override
	public StatementHandler getStatementHandler() {
		return this.statementHandler;
	}

	@Override
	public ResultSetHandler getResultSetHandler() {
		return this.resultSetHandler;
	}
	
	private static boolean isNull(Object value) throws SQLException {
		return value ==null ? true:false;
	}
	private static boolean setNullValue(PreparedStatement pstmt, int parameterIndex, int sqlType, Object value) throws SQLException {
		if(value ==null){
			pstmt.setNull(parameterIndex, sqlType);
			return true; 
		}
		
		return false;
	}
	
	public static DataType getDataType(int sqlType) {
		if(allTypeInfo.containsKey(sqlType)) {
			return allTypeInfo.get(sqlType);
		}
		return DefaultDataType.OTHER;
	}
	
	public static DataType getDataType(String typeName) {
		for (DefaultDataType datatype : DefaultDataType.values()) {
			if(datatype.name().equalsIgnoreCase(typeName)) {
				return datatype;
			}
		}
		return DefaultDataType.OTHER;
	}
}