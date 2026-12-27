package com.varsql.core.db.dataedit;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.List;

/**
 * 테이블 데이터 수정(작업 화면의 테이블 우클릭 > 데이터 수정). 행의 수정 / 추가 / 삭제.
 * DB 마다 행을 가리키는 방법이 달라 DB 별 구현(com.varsql.db.ext.{db}.{Db}TableDataEditor)을
 * MetaBeanConfig.tableDataEditorBean 으로 등록한다. 등록하지 않은 DB 는 TableDataEditorOther 를 쓴다.
 *
 * 행을 가리키는 순서: ① DB 의 행 식별자(Oracle ROWID, PostgreSQL ctid 등) ② primary key ③ 비교할 수 있는 모든 컬럼.
 */
public interface TableDataEditor {

	/**
	 * 수정에 필요한 정보(행을 가리키는 방법, 컬럼, 조회 SQL).
	 */
	TableEditInfo editInfo(Connection conn, String schema, String tableName) throws SQLException;

	/**
	 * 바뀐 행(수정 / 추가 / 삭제)을 주어진 순서대로 반영한다. 호출한 쪽이 트랜잭션을 관리한다(모두 끝나면 commit, 예외면 rollback).
	 * 한 행의 처리가 정확히 1 건에 반영되지 않으면 TableDataEditException 을 던진다.
	 *
	 * @return 반영한 행 수
	 */
	TableEditResult applyEdits(Connection conn, String schema, String tableName, List<TableRowEdit> rows) throws SQLException;
}
