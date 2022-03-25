package com.varsql.core.db.util;

import java.sql.Date;
import java.sql.Time;
import java.sql.Timestamp;

import org.apache.commons.lang3.time.FastDateFormat;
import org.joda.time.DateTime;
import org.joda.time.format.DateTimeFormat;
import org.joda.time.format.DateTimeFormatter;

public final class VarsqlDateUtils {
	
	private VarsqlDateUtils() {};
	
	// 날짜 포켓.
	final static String DATE_FORMAT = "yyyy-MM-dd";

	final static String TIME_FORMAT = "HH:mm:ss.SSS";

	final static String TIMESTAMP_FORMAT = "yyyy-MM-dd HH:mm:ss.SSS";

	final static DateTimeFormatter dateFormatter = DateTimeFormat.forPattern(DATE_FORMAT);
	final static DateTimeFormatter timeFormatter = DateTimeFormat.forPattern(TIME_FORMAT);
	final static DateTimeFormatter timestampFormatter = DateTimeFormat.forPattern(TIMESTAMP_FORMAT);

	public static void main(String[] args) {

		//DateTimeFormatter dateTimeFormatter = DateTimeFormatter.ofPattern(DATE_FORMAT);
		new DateTime();
		// date foramt 변경 할것.
		
		System.out.println(dateFormat(System.currentTimeMillis()));
		System.out.println(timeFormat(System.currentTimeMillis()));
		System.out.println(timestampFormat(System.currentTimeMillis()));
	}
	
	public static String format(Date date, String foramt){
		return FastDateFormat.getInstance(foramt).format(dateFormatter);
	}
	
	public static String dateFormat(long timeMilli){
		return new DateTime(timeMilli).toString(dateFormatter);
	}
	
	public static String dateFormat(Date date){
		return new DateTime(date).toString(dateFormatter);
	}
	
	public static String timeFormat(Time time){
		return new DateTime(time).toString(timeFormatter);
	}
	public static String timeFormat(long timeMilli){
		return new DateTime(timeMilli).toString(timeFormatter);
	}
	
	
	public static String timestampFormat(Timestamp timestamp){
		return new DateTime(timestamp).toString(timestampFormatter);
	}
	public static String timestampFormat(long timeMilli){
		return new DateTime(timeMilli).toString(timestampFormatter);
	}
	
	
}
