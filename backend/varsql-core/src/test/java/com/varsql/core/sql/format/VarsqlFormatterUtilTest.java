package com.varsql.core.sql.format;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.test.BaseTest;

/** SQL 포맷(daracl-sql-formatter) */
class VarsqlFormatterUtilTest extends BaseTest {

	@Test
	void formatsSqlByDialect() {
		var result = VarsqlFormatterUtil.formatResponseResult("select a,b from t1 where a=1 and b=#{b} order by a", DBVenderType.MYSQL);

		String sql = result.getBody().getItem();
		assertNull(result.getHeader().getResultMessage(), "오류 없음");
		assertTrue(sql.contains("\n"), sql);
		assertTrue(sql.contains("#{b}"), "파라미터는 그대로 : " + sql);
		assertTrue(sql.toLowerCase().indexOf("from") > sql.toLowerCase().indexOf("select"), sql);
	}

	@Test
	void formatsTestQueries() {
		for (String path : new String[] { "/query/formatTestQuery.txt", "/query/mybatisFormatTestQuery.txt" }) {
			String source = getResourceContent(path);
			String sql = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL);
			assertTrue(!sql.isBlank(), path);
			// 포맷은 공백만 바꾼다
			assertEquals(source.replaceAll("\\s+", "").toLowerCase(), sql.replaceAll("\\s+", "").toLowerCase(), path);
		}
	}
}
