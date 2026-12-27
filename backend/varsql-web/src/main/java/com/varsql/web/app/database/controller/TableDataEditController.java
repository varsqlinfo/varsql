package com.varsql.web.app.database.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.database.service.TableDataEditService;
import com.varsql.web.dto.db.DBMetadataRequestDTO;

import lombok.RequiredArgsConstructor;

/**
 * 테이블 데이터 수정(작업 화면의 테이블 우클릭 > 데이터 수정).
 * conuid 는 경로 변수에서 DBMetadataRequestDTO.setConuid 로 바인딩되어 로그인 사용자의 DB 정보를 찾는다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/data-edit")
@RequiredArgsConstructor
public class TableDataEditController {

	private final TableDataEditService tableDataEditService;

	/**
	 * 수정 정보. 파라미터 : objectName(테이블), schema.
	 * 결과 : body.item(keyType : ROWID / PK / ALL, keyColumns, columns, selectSql, rowIdColumn, editable, message)
	 */
	@GetMapping("/info")
	public ResponseResult<?> info(DBMetadataRequestDTO param) {
		return tableDataEditService.info(param);
	}

	/**
	 * 바뀐 행(수정 / 추가 / 삭제) 반영. 파라미터 : objectName, schema, rows(JSON : [{action, rowId, original, values}]).
	 * 모든 행이 한 건씩 반영되어야 commit 한다. 아니면 전체를 rollback 한다.
	 */
	@PostMapping("/apply")
	public ResponseResult<?> apply(DBMetadataRequestDTO param, @RequestParam(value = "rows", required = false) String rows) {
		return tableDataEditService.apply(param, rows);
	}
}
