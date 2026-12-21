package com.varsql.core.task.transfer.reader;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

/** 페이징 쿼리 ORDER BY 에 들어가는 정렬 컬럼 이름 검사 */
class DBReaderSortColumnTest {

	@Test
	void identifiersAreAllowed() {
		assertTrue(DBReader.isSafeSortColumn("USER_ID"));
		assertTrue(DBReader.isSafeSortColumn("a.reg_dt"));
		assertTrue(DBReader.isSafeSortColumn("사용자명"));
		assertTrue(DBReader.isSafeSortColumn("COL$1#"));
		assertTrue(DBReader.isSafeSortColumn("\"Mixed Case\""));
		assertTrue(DBReader.isSafeSortColumn("`my col`"));
		assertTrue(DBReader.isSafeSortColumn("[my col]"));
	}

	@Test
	void expressionsAreRejected() {
		assertFalse(DBReader.isSafeSortColumn(null));
		assertFalse(DBReader.isSafeSortColumn(""));
		assertFalse(DBReader.isSafeSortColumn("A DESC"));
		assertFalse(DBReader.isSafeSortColumn("A; DROP TABLE T"));
		assertFalse(DBReader.isSafeSortColumn("A -- x"));
		assertFalse(DBReader.isSafeSortColumn("(select 1)"));
		assertFalse(DBReader.isSafeSortColumn("\"a\" or \"b\""));
		assertFalse(DBReader.isSafeSortColumn("A,B"));
	}
}
