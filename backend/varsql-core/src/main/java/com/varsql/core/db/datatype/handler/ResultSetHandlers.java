package com.varsql.core.db.datatype.handler;

import java.sql.ResultSet;
import java.sql.SQLException;

import com.varsql.core.db.datatype.DataExceptionReturnType;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DataTypeHandler;
import com.varsql.core.db.datatype.DefaultDataType;

/**
 * 여러 DB 타입이 함께 쓰는 결과 값 읽기 처리기.
 *
 * <ul>
 *   <li>bit : BIT(n) 을 비트 문자열(10101010)로 읽는다. 드라이버마다 주는 값이 달라(Boolean, byte[], 16진 글자) 그대로 쓰면 값이 틀리게 보인다.</li>
 *   <li>text : 드라이버가 주는 글자 그대로 읽는다.</li>
 *   <li>zoned : 시간대가 있는 시간 타입. 화면에는 드라이버가 주는 글자(시간대 포함)를 보여 주고, 내보내기 값은 기준 타입과 같이 읽는다.</li>
 * </ul>
 */
public final class ResultSetHandlers {

	private ResultSetHandlers() {}

	/**
	 * BIT 처리기.
	 *
	 * @param rightAligned 바이트 안에서 비트가 오른쪽(낮은 자리)에 붙는 DB 면 true.
	 *                     MySQL / MariaDB 는 숫자처럼 오른쪽에 붙고(BIT(5) b'00010' → 0x02), CUBRID 는 왼쪽에 붙는다(→ 0x10).
	 */
	public static ResultSetHandler bit(boolean rightAligned) {
		return new ResultSetHandler() {
			@Override
			public Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException {
				int precision = 1;
				try {
					precision = rs.getMetaData().getPrecision(columnIndex);
				}catch(SQLException e) {
					// 길이를 알 수 없으면 한 자리로 본다
				}

				if(precision <= 1) {
					Object value;
					try {
						value = rs.getObject(columnIndex);
					}catch(SQLException e) {
						return rs.getString(columnIndex);
					}
					// CUBRID BIT(1) 은 byte[](0x80)로 온다
					if(value instanceof byte[]) return bitText((byte[])value, 1, rightAligned);
					return ResultSetHandler.safeValue(dataType, value);
				}

				// 여러 자리 : getObject 는 쓰지 않는다. HSQLDB 와 CUBRID(BIT(8)) 는 Boolean 을, PostgreSQL 은 오류를 준다
				String text = null;
				try {
					text = rs.getString(columnIndex);
				}catch(SQLException e) {
					// 글자로 읽을 수 없으면 바이트로 읽는다
				}
				// HSQLDB, PostgreSQL 은 비트 문자열을 그대로 준다
				if(text != null && text.length() == precision && isBits(text)) return text;

				byte[] bytes;
				try {
					bytes = rs.getBytes(columnIndex);
				}catch(SQLException e) {
					return text;
				}
				if(bytes == null) return null;
				return bitText(bytes, precision, rightAligned);
			}
		};
	}

	/** 드라이버가 주는 글자 그대로 읽는다 */
	public static ResultSetHandler text() {
		return new ResultSetHandler() {
			@Override
			public Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException {
				return rs.getString(columnIndex);
			}
		};
	}

	/**
	 * 시간대가 있는 시간 타입의 처리기. 값을 넣는 처리(statement)는 기준 타입과 같다.
	 *
	 * @param base 기준 타입(TIME, TIMESTAMP)
	 */
	public static DataTypeHandler zoned(DefaultDataType base) {
		return DataTypeHandler.builder().statementHandler(base.getStatementHandler()).resultSetHandler(new ResultSetHandler() {
			@Override
			public Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException {
				// 내보내기 값(isFormatValue = false)은 기준 타입과 같이 읽는다
				if(!isFormatValue) return base.getResultSetHandler().getValue(dataType, rs, columnIndex, dert, false);

				// Timestamp 로 읽으면 시간대가 사라지고(H2) 드라이버에 따라 시각이 틀어진다(CUBRID 는 +09:00 의 10:20 을 19:20 으로 준다)
				try {
					return rs.getString(columnIndex);
				}catch(SQLException e) {
					return base.getResultSetHandler().getValue(dataType, rs, columnIndex, dert, true);
				}
			}
		}).build();
	}

	/** 바이트를 비트 문자열로 바꾼다. 바이트가 길이보다 길면 정렬 방향에 맞춰 잘라 낸다 */
	public static String bitText(byte[] bytes, int precision, boolean rightAligned) {
		StringBuilder sb = new StringBuilder(bytes.length * 8);
		for(byte b : bytes) {
			for(int i = 7; i >= 0; i--) {
				sb.append((b >> i & 1) == 1 ? '1' : '0');
			}
		}
		int length = sb.length();
		if(precision <= 0 || precision == length) return sb.toString();
		if(precision < length) {
			return rightAligned ? sb.substring(length - precision) : sb.substring(0, precision);
		}
		// 바이트가 모자라면 0 으로 채운다
		StringBuilder pad = new StringBuilder();
		for(int i = length; i < precision; i++) pad.append('0');
		return rightAligned ? pad.append(sb).toString() : sb.append(pad).toString();
	}

	private static boolean isBits(String text) {
		for(int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			if(c != '0' && c != '1') return false;
		}
		return text.length() > 0;
	}
}
