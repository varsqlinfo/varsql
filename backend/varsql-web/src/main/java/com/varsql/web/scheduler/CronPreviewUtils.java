package com.varsql.web.scheduler;

import java.text.ParseException;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TimeZone;

import org.quartz.CronExpression;

/**
 * Quartz cron 식 검사와 다음 실행 시각 미리 보기(화면 cron 빌더의 previewProvider 용).
 * 일정은 Quartz 로 실행하므로 Quartz 가 받아들이는 식인지 서버에서 확인한다.
 *
 * 2026. 12. 20. 추가.
 */
public final class CronPreviewUtils {

	/** 미리 보기 최대 건수 */
	public static final int MAX_COUNT = 100;

	private static final DateTimeFormatter FORMAT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

	private CronPreviewUtils() {}

	/**
	 * @param expression Quartz cron 식
	 * @param timezone IANA 시간대(없거나 잘못되면 서버 기본 시간대)
	 * @param count 다음 실행 시각 건수(1 ~ 100)
	 * @param base 기준 시각
	 * @return valid, expression, timezone, baseTime, nextExecutions, errors
	 */
	public static Map<String, Object> preview(String expression, String timezone, int count, Date base) {
		ZoneId zone = zoneOf(timezone);
		String expr = expression == null ? "" : expression.trim();

		Map<String, Object> result = new LinkedHashMap<>();
		result.put("expression", expr);
		result.put("timezone", zone.getId());
		result.put("baseTime", ZonedDateTime.ofInstant(base.toInstant(), zone).format(FORMAT));

		CronExpression cron;
		try {
			cron = new CronExpression(expr);
		} catch (ParseException | RuntimeException e) {
			result.put("valid", false);
			result.put("nextExecutions", List.of());
			result.put("errors", List.of(e.getMessage() == null ? "invalid cron expression" : e.getMessage()));
			return result;
		}
		cron.setTimeZone(TimeZone.getTimeZone(zone));

		int size = Math.max(1, Math.min(MAX_COUNT, count));
		List<String> next = new ArrayList<>(size);
		Date after = base;
		for (int i = 0; i < size; i++) {
			Date time = cron.getNextValidTimeAfter(after);
			if (time == null) break;
			next.add(ZonedDateTime.ofInstant(time.toInstant(), zone).format(FORMAT));
			after = time;
		}

		result.put("valid", true);
		result.put("nextExecutions", next);
		result.put("errors", List.of());
		return result;
	}

	private static ZoneId zoneOf(String timezone) {
		if (timezone != null && !timezone.isBlank()) {
			try {
				return ZoneId.of(timezone.trim());
			} catch (RuntimeException e) {
				// 잘못된 시간대는 서버 기본 시간대로
			}
		}
		return ZoneId.systemDefault();
	}
}
