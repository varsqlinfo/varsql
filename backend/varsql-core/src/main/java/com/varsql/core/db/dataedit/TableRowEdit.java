package com.varsql.core.db.dataedit;

import java.util.LinkedHashMap;
import java.util.Map;

import lombok.Getter;
import lombok.Setter;

/**
 * 바꾼 행 하나(수정 / 추가 / 삭제).
 */
@Getter
@Setter
public class TableRowEdit {
	/** 행에 할 일 */
	public enum Action { UPDATE, INSERT, DELETE }

	/** 없으면 UPDATE */
	private Action action = Action.UPDATE;
	/** 행 식별자(ROWID 방식일 때) */
	private String rowId;
	/** 고치기 전 값(컬럼 이름 → 값). PK / ALL 방식의 조건에 쓴다 */
	private Map<String, Object> original = new LinkedHashMap<>();
	/** UPDATE : 바꾼 값(컬럼 이름 → 새 값. 바꾼 컬럼만). INSERT : 넣을 값(적지 않은 컬럼은 DB 의 기본값). DELETE : 쓰지 않는다 */
	private Map<String, Object> values = new LinkedHashMap<>();
}
