package com.varsql.core.db.dataedit;

import java.sql.SQLException;

/**
 * 한 행의 처리(수정 / 추가 / 삭제)가 정확히 1 건에 반영되지 않았다(0 건 : 행을 찾지 못함, 2 건 이상 : 같은 조건의 행이 여러 개).
 * 이 예외가 나면 호출한 쪽은 전체를 rollback 한다.
 */
public class TableDataEditException extends SQLException {
	private static final long serialVersionUID = 1L;

	/** 요청한 행 목록에서의 순번(0 부터) */
	private final int rowIndex;
	/** 반영된 건수 */
	private final int affected;

	public TableDataEditException(int rowIndex, int affected) {
		super(String.format("row %d : %d rows affected (expected 1)", rowIndex + 1, affected));
		this.rowIndex = rowIndex;
		this.affected = affected;
	}

	public int getRowIndex() {
		return rowIndex;
	}

	public int getAffected() {
		return affected;
	}
}
