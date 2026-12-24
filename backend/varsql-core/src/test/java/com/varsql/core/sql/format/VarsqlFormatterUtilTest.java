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

	/** 설정 > SQL 포맷 설정 값이 포맷 결과에 반영된다 */
	@Test
	void appliesFormatOption() {
		String source = "select a,b from t1 where a=1 and b=2";

		String upper = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("keywordCase", "upper")));
		assertTrue(upper.contains("SELECT") && upper.contains("FROM") && upper.contains("WHERE"), upper);

		String lower = VarsqlFormatterUtil.format("SELECT a FROM t1", DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("keywordCase", "LOWER")));
		assertTrue(lower.contains("select") && lower.contains("from"), lower);

		String leading = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("commaPosition", "LEADING")));
		assertTrue(leading.lines().anyMatch(line -> line.trim().startsWith(",")), leading);
		String trailing = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("commaPosition", "TRAILING")));
		assertTrue(trailing.lines().noneMatch(line -> line.trim().startsWith(",")), trailing);

		String tabs = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("useTabs", "true")));
		assertTrue(tabs.contains("\t"), tabs);
		String indent4 = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of("indentSize", "4")));
		assertTrue(indent4.lines().anyMatch(line -> line.startsWith("    ") && !line.startsWith("     ")), indent4);
	}

	/** 설정이 없거나 틀리면 설정을 넣기 전과 같은 결과 */
	@Test
	void fallsBackToDefaultOption() {
		String source = "select a,b from t1 where a=1 and b=2;select 1";
		String base = VarsqlFormatterUtil.format(source, DBVenderType.MYSQL);

		assertEquals(base, VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, null));
		assertEquals(base, VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(null)));
		assertEquals(base, VarsqlFormatterUtil.format(source, DBVenderType.MYSQL, VarsqlFormatOption.of(java.util.Map.of(
				"keywordCase", "weird", "indentSize", "999", "useTabs", "maybe", "commaPosition", "", "maxInlineWidth", "-1", "linesBetweenStatements", "x"))));
	}
}
