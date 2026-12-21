package com.varsql.core.sql.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Map;

import org.junit.jupiter.api.Test;

/**
 * SQL Task 파라미터(JSON 배열 [{key, value}]) 변환.
 */
class SQLUtilsParamTest {

	@Test
	void 파라미터가_없으면_빈_map() {
		// 이전에는 NullPointerException 으로 Task 실행이 실패했다
		assertTrue(SQLUtils.stringParamListToMap(null).isEmpty());
		assertTrue(SQLUtils.stringParamListToMap("").isEmpty());
		assertTrue(SQLUtils.stringParamListToMap("[]").isEmpty());
	}

	@Test
	void key_value_목록을_map_으로() {
		Map<?, ?> map = SQLUtils.stringParamListToMap("[{\"key\":\"id\",\"value\":\"1\"},{\"key\":\"name\",\"value\":\"a\"}]");
		assertEquals("1", map.get("id"));
		assertEquals("a", map.get("name"));
	}
}
