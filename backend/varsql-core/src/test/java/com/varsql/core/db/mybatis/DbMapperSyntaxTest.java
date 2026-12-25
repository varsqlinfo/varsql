package com.varsql.core.db.mybatis;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;

/**
 * DB 별 메타 쿼리(db/ext/*Mapper.xml)의 조건 조립 오류를 막는다.
 *
 * <pre>
 * 객체 이름을 지정해 조회할 때만 붙는 조건이라 목록 화면에서는 드러나지 않고,
 * 메타 정보 · DDL 을 볼 때 SQL 문법 오류가 나서 빈 값으로 보인다
 * (SQL Server 2026-12-24, MySQL · MariaDB 2026-12-25 에 실제로 발견).
 * </pre>
 */
class DbMapperSyntaxTest {

	private static final String[] MAPPERS = {
		"cubridMapper.xml", "cubridMapper-11.1.0.xml", "h2Mapper.xml", "h2Mapper-1.4.200.xml", "mariadbMapper.xml", "mysqlMapper.xml"
		, "oracleMapper.xml", "postgresqlMapper.xml", "sqlserverMapper.xml", "sqlserverMapper-10.0.0.xml", "sybaseMapper.xml", "tiberoMapper.xml"
	};

	/** and 바로 뒤의 foreach 가 다시 "and (" 로 열면 "and and (" 가 된다 */
	private static final Pattern DOUBLE_AND = Pattern.compile("(?i)\\band\\s*<foreach\\b[^>]*open=\"\\s*and\\s*\\(");

	private static String read(String name) throws Exception {
		try (InputStream in = DbMapperSyntaxTest.class.getResourceAsStream("/db/ext/" + name)) {
			assertTrue(in != null, name + " 을 찾을 수 없다");
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
	}

	@Test
	void 이름_조건이_and_를_두_번_붙이지_않는다() throws Exception {
		List<String> found = new ArrayList<>();
		for (String mapper : MAPPERS) {
			String text = read(mapper);
			Matcher matcher = DOUBLE_AND.matcher(text);
			while (matcher.find()) {
				int line = text.substring(0, matcher.start()).split("\n", -1).length;
				found.add(mapper + ":" + line);
			}
		}
		assertTrue(found.isEmpty(), "and and ( 가 되는 조건 : " + found);
	}
}
