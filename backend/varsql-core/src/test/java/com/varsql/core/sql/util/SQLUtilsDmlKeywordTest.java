package com.varsql.core.sql.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

/** 파서가 해석하지 못한 문장의 결과 메시지에 쓰는 명령 이름 */
class SQLUtilsDmlKeywordTest {

	@Test
	void 입력_수정_삭제문의_첫_단어를_찾는다() {
		assertEquals("INSERT", SQLUtils.dmlKeyword("insert into t values (TIME WITH TIME ZONE '10:20:30+09:00')"));
		assertEquals("UPDATE", SQLUtils.dmlKeyword("  \n\tUpdate t set a = TIMETZ '10:20:30+09'"));
		assertEquals("DELETE", SQLUtils.dmlKeyword("-- 주석\n/* 여러 줄\n 주석 */ delete from t"));
		assertEquals("MERGE", SQLUtils.dmlKeyword("MERGE INTO t USING s ON (1=1)"));
	}

	@Test
	void 다른_문장은_null_이다() {
		assertNull(SQLUtils.dmlKeyword(null));
		assertNull(SQLUtils.dmlKeyword(""));
		assertNull(SQLUtils.dmlKeyword("create table t (a int)"));
		assertNull(SQLUtils.dmlKeyword("inserts into t"));
		assertNull(SQLUtils.dmlKeyword("/* 닫히지 않은 주석 insert"));
		assertNull(SQLUtils.dmlKeyword("select 'insert'"));
	}
}
