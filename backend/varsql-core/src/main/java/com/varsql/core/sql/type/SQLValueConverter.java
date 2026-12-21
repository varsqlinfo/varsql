package com.varsql.core.sql.type;

import java.io.InputStream;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.sql.Date;
import java.sql.Time;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.time.DateTimeException;
import java.time.format.ResolverStyle;
import java.util.Base64;
import java.util.List;
import java.util.function.Function;
import java.util.regex.Pattern;

import com.varsql.core.exception.SqlParameterConvertException;

/**
 * -----------------------------------------------------------------------------
 * @desc		: SQL 바인딩 값을 jdbcType(SQLDataType)에 맞는 자바 타입으로 바꾼다.
 *
 * <ul>
 *   <li>이미 맞는 타입이면 그대로 쓰고, 문자열이면 아래 형식 상수로 파싱한다. 숫자(Number)는 다른 숫자 타입으로 바꾸며 범위를 넘으면 오류다(자르지 않는다).</li>
 *   <li>null 은 null. 문자열은 앞뒤 공백을 없앤 뒤 파싱하고, 빈 문자열은 문자 타입(VARCHAR / CHAR 류)은 그대로, 나머지 타입은 null 로 본다.</li>
 *   <li>변환하지 못하면 {@link SqlParameterConvertException}(파라미터 이름, jdbcType, 기대 형식, 받은 값).</li>
 *   <li>변환 대상이 아닌 타입(OBJECT, BLOB, ARRAY 등)은 값을 그대로 돌려준다.</li>
 *   <li>날짜 문자열은 시간대 변환 없이 서버 기본 시간대로 읽는다(LocalDate.parse → Date.valueOf).</li>
 * </ul>
 * @author		: ytkim
 *-----------------------------------------------------------------------------
 */
public final class SQLValueConverter {

	/** DATE 문자열 형식(앞에서부터 시도). 형식을 더하려면 여기에 추가한다 */
	public static final List<DateTimeFormatter> DATE_FORMATS = List.of(
			DateTimeFormatter.ISO_LOCAL_DATE					// yyyy-MM-dd
			, DateTimeFormatter.ofPattern("uuuuMMdd").withResolverStyle(ResolverStyle.STRICT)	// yyyyMMdd
	);

	/** TIME 문자열 형식 */
	public static final List<DateTimeFormatter> TIME_FORMATS = List.of(
			DateTimeFormatter.ofPattern("HH:mm:ss").withResolverStyle(ResolverStyle.STRICT)
			, DateTimeFormatter.ofPattern("HH:mm").withResolverStyle(ResolverStyle.STRICT)
	);

	/** TIMESTAMP 문자열 형식. 날짜만 있으면 DATE_FORMATS 로 읽어 00:00:00 으로 본다 */
	public static final List<DateTimeFormatter> TIMESTAMP_FORMATS = List.of(
			new DateTimeFormatterBuilder()					// yyyy-MM-dd HH:mm:ss[.SSS]
					.append(DateTimeFormatter.ISO_LOCAL_DATE)
					.appendLiteral(' ')
					.append(DateTimeFormatter.ISO_LOCAL_TIME)
					.toFormatter()
					.withResolverStyle(ResolverStyle.STRICT)
			, DateTimeFormatter.ISO_LOCAL_DATE_TIME			// yyyy-MM-ddTHH:mm:ss
	);

	/** 오류 메시지의 기대 형식 */
	static final String FORMAT_INTEGER = "integer (-12, +3)";
	static final String FORMAT_DECIMAL = "number (1234.56, -1E3)";
	static final String FORMAT_BOOLEAN = "true / false / Y / N / 1 / 0";
	static final String FORMAT_DATE = "yyyy-MM-dd, yyyyMMdd";
	static final String FORMAT_TIME = "HH:mm, HH:mm:ss";
	static final String FORMAT_TIMESTAMP = "yyyy-MM-dd HH:mm:ss[.SSS], yyyy-MM-ddTHH:mm:ss, yyyy-MM-dd";
	static final String FORMAT_BINARY = "base64";

	private static final Pattern INTEGER_PATTERN = Pattern.compile("[+-]?\\d+");

	private SQLValueConverter() {}

	/**
	 * 값을 dataType 에 맞는 자바 타입으로 바꾼다.
	 *
	 * @param dataType  jdbcType
	 * @param value     바인딩 값
	 * @param paramName 파라미터 이름(오류 메시지용)
	 * @return 변환된 값. 값이 null 이거나 빈 문자열(문자 타입 제외)이면 null
	 */
	public static Object convert(SQLDataType dataType, Object value, String paramName) {
		if (value == null || dataType == null) {
			return value;
		}

		if (isStringType(dataType)) {
			return value instanceof String ? value : String.valueOf(value);
		}

		if (!isConvertType(dataType)) {
			return value;
		}

		Object val = value;
		if (val instanceof String str) {
			str = str.trim();
			if (str.isEmpty()) {
				return null;
			}
			val = str;
		}

		try {
			return switch (dataType) {
				case TINYINT, INTEGER -> toBigInteger(val).intValueExact();
				case SMALLINT -> toBigInteger(val).shortValueExact();
				case BIGINT -> toBigInteger(val).longValueExact();
				case NUMERIC, DECIMAL -> toBigDecimal(val);
				case REAL, FLOAT -> toFloat(val);
				case DOUBLE -> toDouble(val);
				case BOOLEAN, BIT -> toBoolean(val);
				case DATE -> toDate(val);
				case TIME -> toTime(val);
				case TIMESTAMP -> toTimestamp(val);
				case BINARY, VARBINARY, LONGVARBINARY -> toBinary(val);
				default -> val;
			};
		} catch (ConvertFailException | ArithmeticException | IllegalArgumentException | DateTimeException e) {
			throw new SqlParameterConvertException(paramName, dataType.name(), expectedFormat(dataType), value, e);
		}
	}

	/** 문자 타입(값을 문자열로 바인딩) */
	static boolean isStringType(SQLDataType dataType) {
		return switch (dataType) {
			case CHAR, VARCHAR, LONGVARCHAR, NVARCHAR, NCHAR -> true;
			default -> false;
		};
	}

	/** 변환 대상 타입 */
	static boolean isConvertType(SQLDataType dataType) {
		return switch (dataType) {
			case TINYINT, INTEGER, SMALLINT, BIGINT, NUMERIC, DECIMAL, REAL, FLOAT, DOUBLE, BOOLEAN, BIT
				, DATE, TIME, TIMESTAMP, BINARY, VARBINARY, LONGVARBINARY -> true;
			default -> false;
		};
	}

	/** 오류 메시지의 기대 형식 */
	static String expectedFormat(SQLDataType dataType) {
		return switch (dataType) {
			case TINYINT, INTEGER, SMALLINT, BIGINT -> FORMAT_INTEGER;
			case NUMERIC, DECIMAL, REAL, FLOAT, DOUBLE -> FORMAT_DECIMAL;
			case BOOLEAN, BIT -> FORMAT_BOOLEAN;
			case DATE -> FORMAT_DATE;
			case TIME -> FORMAT_TIME;
			case TIMESTAMP -> FORMAT_TIMESTAMP;
			case BINARY, VARBINARY, LONGVARBINARY -> FORMAT_BINARY;
			default -> dataType.name();
		};
	}

	/** 정수(소수부가 있거나 정수 형식 문자열이 아니면 오류) */
	private static BigInteger toBigInteger(Object val) {
		if (val instanceof String str) {
			if (!INTEGER_PATTERN.matcher(str).matches()) {
				throw new ConvertFailException();
			}
			return new BigInteger(str);
		}
		if (val instanceof BigInteger bi) {
			return bi;
		}
		if (val instanceof Long || val instanceof Integer || val instanceof Short || val instanceof Byte) {
			return BigInteger.valueOf(((Number) val).longValue());
		}
		// 소수부가 있으면 ArithmeticException(자르지 않는다)
		return toBigDecimal(val).toBigIntegerExact();
	}

	private static BigDecimal toBigDecimal(Object val) {
		if (val instanceof BigDecimal bd) {
			return bd;
		}
		if (val instanceof BigInteger bi) {
			return new BigDecimal(bi);
		}
		if (val instanceof Long || val instanceof Integer || val instanceof Short || val instanceof Byte) {
			return BigDecimal.valueOf(((Number) val).longValue());
		}
		if (val instanceof Float f) {
			// float 값을 그대로(double 로 넓히면 0.1f → 0.100000001490116...)
			return new BigDecimal(Float.toString(f));
		}
		if (val instanceof Number num) {
			// NaN / Infinity 는 NumberFormatException
			return BigDecimal.valueOf(num.doubleValue());
		}
		if (val instanceof String str) {
			return new BigDecimal(str);
		}
		throw new ConvertFailException();
	}

	private static Float toFloat(Object val) {
		if (val instanceof Float f) {
			return f;
		}
		float result = toBigDecimal(val).floatValue();
		if (Float.isInfinite(result)) {
			throw new ArithmeticException("float overflow");
		}
		return result;
	}

	private static Double toDouble(Object val) {
		if (val instanceof Double d) {
			return d;
		}
		if (val instanceof Float f) {
			return f.doubleValue();
		}
		double result = toBigDecimal(val).doubleValue();
		if (Double.isInfinite(result)) {
			throw new ArithmeticException("double overflow");
		}
		return result;
	}

	private static Boolean toBoolean(Object val) {
		if (val instanceof Boolean b) {
			return b;
		}
		if (val instanceof Number num) {
			int intVal = toBigInteger(num).intValueExact();
			if (intVal == 1) {
				return Boolean.TRUE;
			}
			if (intVal == 0) {
				return Boolean.FALSE;
			}
			throw new ConvertFailException();
		}
		if (val instanceof String str) {
			if ("true".equalsIgnoreCase(str) || "Y".equalsIgnoreCase(str) || "1".equals(str)) {
				return Boolean.TRUE;
			}
			if ("false".equalsIgnoreCase(str) || "N".equalsIgnoreCase(str) || "0".equals(str)) {
				return Boolean.FALSE;
			}
		}
		throw new ConvertFailException();
	}

	private static Date toDate(Object val) {
		if (val instanceof Date d) {
			return d;
		}
		if (val instanceof LocalDate ld) {
			return Date.valueOf(ld);
		}
		if (val instanceof java.util.Date d) {
			return new Date(d.getTime());
		}
		if (val instanceof String str) {
			return Date.valueOf(parse(str, DATE_FORMATS, LocalDate::from));
		}
		throw new ConvertFailException();
	}

	private static Time toTime(Object val) {
		if (val instanceof Time t) {
			return t;
		}
		if (val instanceof LocalTime lt) {
			return Time.valueOf(lt);
		}
		if (val instanceof String str) {
			return Time.valueOf(parse(str, TIME_FORMATS, LocalTime::from));
		}
		throw new ConvertFailException();
	}

	private static Timestamp toTimestamp(Object val) {
		if (val instanceof Timestamp ts) {
			return ts;
		}
		if (val instanceof LocalDateTime ldt) {
			return Timestamp.valueOf(ldt);
		}
		if (val instanceof LocalDate ld) {
			return Timestamp.valueOf(ld.atStartOfDay());
		}
		if (val instanceof java.util.Date d) {
			return new Timestamp(d.getTime());
		}
		if (val instanceof String str) {
			LocalDateTime ldt = tryParse(str, TIMESTAMP_FORMATS, LocalDateTime::from);
			if (ldt == null) {
				ldt = parse(str, DATE_FORMATS, LocalDate::from).atStartOfDay();
			}
			return Timestamp.valueOf(ldt);
		}
		throw new ConvertFailException();
	}

	/** byte[] / InputStream 은 그대로, 문자열은 Base64 로 읽는다 */
	private static Object toBinary(Object val) {
		if (val instanceof byte[] || val instanceof InputStream) {
			return val;
		}
		if (val instanceof String str) {
			// 잘못된 Base64 는 IllegalArgumentException
			return Base64.getDecoder().decode(str);
		}
		throw new ConvertFailException();
	}

	private static <T> T parse(String str, List<DateTimeFormatter> formats, Function<java.time.temporal.TemporalAccessor, T> query) {
		T result = tryParse(str, formats, query);
		if (result == null) {
			throw new ConvertFailException();
		}
		return result;
	}

	private static <T> T tryParse(String str, List<DateTimeFormatter> formats, Function<java.time.temporal.TemporalAccessor, T> query) {
		for (DateTimeFormatter format : formats) {
			try {
				return query.apply(format.parse(str));
			} catch (DateTimeException e) {
				// 다음 형식 시도
			}
		}
		return null;
	}

	/** 받을 수 없는 값 / 형식(SqlParameterConvertException 으로 바꾼다) */
	private static final class ConvertFailException extends RuntimeException {
		private static final long serialVersionUID = 1L;

		ConvertFailException() {
			super(null, null, false, false);
		}
	}
}
