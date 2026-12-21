package com.varsql.web.scheduler;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.ZonedDateTime;
import java.util.Date;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

class CronPreviewUtilsTest {

	@SuppressWarnings("unchecked")
	private static List<String> next(Map<String, Object> result) {
		return (List<String>) result.get("nextExecutions");
	}

	private static final Date BASE = Date.from(ZonedDateTime.parse("2026-12-20T10:00:00+09:00[Asia/Seoul]").toInstant());

	@Test
	void 매일_03시_다음_실행_시각() {
		Map<String, Object> result = CronPreviewUtils.preview("0 0 3 * * ?", "Asia/Seoul", 3, BASE);

		assertThat(result.get("valid")).isEqualTo(true);
		assertThat(result.get("timezone")).isEqualTo("Asia/Seoul");
		assertThat(next(result)).containsExactly(
				"2026-12-21T03:00:00+09:00",
				"2026-12-22T03:00:00+09:00",
				"2026-12-23T03:00:00+09:00");
	}

	@Test
	void 평일_quartz_요일_숫자() {
		// Quartz 요일 2-6 은 월~금. 2026-12-20 은 일요일
		Map<String, Object> result = CronPreviewUtils.preview("0 30 9 ? * 2-6", "Asia/Seoul", 2, BASE);

		assertThat(next(result)).containsExactly("2026-12-21T09:30:00+09:00", "2026-12-22T09:30:00+09:00");
	}

	@Test
	void 잘못된_식은_오류() {
		// Quartz 는 일 / 요일을 함께 지정할 수 없다
		Map<String, Object> result = CronPreviewUtils.preview("0 0 3 * * MON", "Asia/Seoul", 3, BASE);

		assertThat(result.get("valid")).isEqualTo(false);
		assertThat(next(result)).isEmpty();
		assertThat((List<?>) result.get("errors")).hasSize(1);
	}

	@Test
	void 건수_제한과_잘못된_시간대() {
		Map<String, Object> result = CronPreviewUtils.preview("0 * * * * ?", "Not/AZone", 1000, BASE);

		assertThat(next(result)).hasSize(CronPreviewUtils.MAX_COUNT);
		assertThat(result.get("timezone")).isEqualTo(java.time.ZoneId.systemDefault().getId());
	}
}
