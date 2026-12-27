package com.varsql.core.db.datatype.handler;

import java.sql.Blob;
import java.sql.Clob;
import java.sql.ResultSet;
import java.sql.SQLException;

import com.varsql.core.db.datatype.DataExceptionReturnType;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DefaultDataType;

public interface ResultSetHandler {
	/**
	 * 바이트 배열 값의 표시 문자열. 그대로 toString 하면 [B@1325dc11 같은 주소가 나온다.
	 * JSON 을 바이트로 돌려주는 드라이버(H2)는 글자로 바꾸고, 그 밖에는 다른 이진 타입과 같이 "타입 이름 BINARY" 로 보여 준다.
	 */
	static Object bytesValue(DataType dataType, byte[] value) {
		if("JSON".equalsIgnoreCase(dataType.getTypeName())) {
			return new String(value, java.nio.charset.StandardCharsets.UTF_8);
		}
		return dataType.getTypeName() + " BINARY";
	}
	
	/**
	 * 드라이버 객체(ROWID, STRUCT, REF ...)를 화면으로 보낼 수 있는 값으로 바꾼다.
	 * 객체를 그대로 두면 응답을 JSON 으로 만들 때 실패한다(Oracle ROWID : No serializer found for class java.io.ByteArrayInputStream).
	 */
	static Object safeValue(DataType dataType, Object obj) {
		if(obj == null || obj instanceof String || obj instanceof Number || obj instanceof Boolean) return obj;
		if(obj instanceof byte[]) return bytesValue(dataType, (byte[])obj);
		try {
			if(obj instanceof java.sql.SQLXML) return ((java.sql.SQLXML)obj).getString();
			if(obj instanceof java.sql.Array) return arrayText(((java.sql.Array)obj).getArray());
			if(obj.getClass().isArray()) return arrayText(obj);
			// InetAddress.toString 은 "호스트/주소" 형식이라 앞에 / 가 붙는다(ClickHouse IPv4, IPv6)
			if(obj instanceof java.net.InetAddress) return ((java.net.InetAddress)obj).getHostAddress();
			return obj.toString();
		}catch(Exception e) {
			return "varsql value error : "+ obj.getClass();
		}
	}
	
	/** 배열 값의 표시 문자열 : [1, 2, 3]. 배열 안의 배열도 펼친다 */
	static String arrayText(Object array) {
		if(array == null) return null;
		if(array instanceof Object[]) return java.util.Arrays.deepToString((Object[])array);
		if(!array.getClass().isArray()) return array.toString();
		int length = java.lang.reflect.Array.getLength(array);
		StringBuilder sb = new StringBuilder("[");
		for(int i = 0; i < length; i++) {
			if(i > 0) sb.append(", ");
			sb.append(java.lang.reflect.Array.get(array, i));
		}
		return sb.append("]").toString();
	}
	
	/** toString 을 따로 만들지 않은 객체인지(클래스이름@해시). 이런 값은 화면에 주소만 보인다 */
	static boolean isIdentityText(Object obj, Object text) {
		return text instanceof String && ((String)text).equals(obj.getClass().getName() + "@" + Integer.toHexString(obj.hashCode()));
	}
	
	default Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert) throws SQLException{
		return getValue(dataType, rs, columnIndex, dert, true);
	}
	
	default Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException{
		Object obj = rs.getObject(columnIndex);
		
		if(obj == null) return null; 
		
		Class<?> superClass = obj.getClass().getSuperclass(); 
		
		if(superClass== java.io.Reader.class || obj instanceof Clob) {
			return DefaultDataType.CLOB.getResultSetHandler().getValue(dataType, rs, columnIndex, dert, isFormatValue);
		}
		
		if(superClass == java.io.InputStream.class || obj instanceof Blob) {
			return dataType.getTypeName() + " BINARY";
		}
		
		if(obj instanceof byte[]) {
			return bytesValue(dataType, (byte[])obj);
		}
		
		// 기존과 같이 글자로 돌려준다. XML · 배열 · 드라이버 객체는 내용이 보이게 바꾼다
		Object value = safeValue(dataType, obj);
		if(isIdentityText(obj, value)) {
			// toString 이 없는 드라이버 객체(HSQLDB BinaryData 등)는 드라이버가 주는 글자를 쓴다
			try {
				String text = rs.getString(columnIndex);
				if(text != null) return text;
			}catch(SQLException e) {
				// 글자로 읽을 수 없으면 아래 값을 쓴다
			}
		}
		return value == null ? null : value.toString();
	}

	default Object getValue(DataType dataType, ResultSet rs, String columnLabel, DataExceptionReturnType dert) throws SQLException {
		return getValue(dataType, rs, columnLabel, dert, true);
	}

	default Object getValue(DataType dataType, ResultSet rs, String columnLabel, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException{
		Object obj = rs.getObject(columnLabel);
		
		if(obj == null) return null; 
		
		Class<?> superClass = obj.getClass().getSuperclass(); 
		
		if(superClass== java.io.Reader.class || obj instanceof Clob) {
			return DefaultDataType.CLOB.getResultSetHandler().getValue(dataType, rs, columnLabel, dert, isFormatValue);
		}
		
		if(superClass == java.io.InputStream.class || obj instanceof Blob) {
			return dataType.getTypeName() + " BINARY";
		}
		
		if(obj instanceof byte[]) {
			return bytesValue(dataType, (byte[])obj);
		}
		
		Object value = safeValue(dataType, obj);
		if(isIdentityText(obj, value)) {
			try {
				String text = rs.getString(columnLabel);
				if(text != null) return text;
			}catch(SQLException e) {
				// 글자로 읽을 수 없으면 아래 값을 쓴다
			}
		}
		return value == null ? null : value.toString();
	}
}

