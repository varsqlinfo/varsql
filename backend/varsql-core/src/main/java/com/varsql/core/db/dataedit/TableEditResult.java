package com.varsql.core.db.dataedit;

import lombok.Getter;

/**
 * 반영한 행 수(추가 / 수정 / 삭제).
 */
@Getter
public class TableEditResult {
	private int inserted;
	private int updated;
	private int deleted;

	void add(TableRowEdit.Action action) {
		if (action == TableRowEdit.Action.INSERT) inserted++;
		else if (action == TableRowEdit.Action.DELETE) deleted++;
		else updated++;
	}

	public int getTotal() {
		return inserted + updated + deleted;
	}
}
