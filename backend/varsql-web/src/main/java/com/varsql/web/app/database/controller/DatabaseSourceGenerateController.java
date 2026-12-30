package com.varsql.web.app.database.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.database.service.DatabaseSourceGenImpl;
import com.varsql.web.dto.user.PreferencesRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * DDL 변환 / 생성 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/utils/gen).
 */
@RestController
@RequestMapping("/api/databases/{conuid}/utils/gen")
@RequiredArgsConstructor
public class DatabaseSourceGenerateController {

	private final DatabaseSourceGenImpl databaseSourceGenImpl;

	/** 테이블 생성 DDL 을 다른 DB DDL 로 변환. 파라미터: schema, convertDb, objectNames ... */
	@PostMapping("/convert-table-ddl")
	public ResponseResult<?> convertTableDDL(PreferencesRequestDTO preferencesInfo,
			@RequestParam(value = "schema", required = true) String schema,
			@RequestParam(value = "convertDb", required = true) String convertDb) throws Exception {
		return VarsqlUtils.getResponseResultItemList(databaseSourceGenImpl.convertTableDDL(preferencesInfo, schema, convertDb));
	}

	/** DB 종류의 데이터 타입 이름(타입 자동 완성용). 파라미터: dbType */
	@GetMapping("/data-types")
	public ResponseResult<?> dataTypes(@RequestParam(value = "dbType", required = true) String dbType) {
		return VarsqlUtils.getResponseResultItemList(databaseSourceGenImpl.dataTypeNames(dbType));
	}

	/** 템플릿으로 테이블 생성 DDL 만들기. 파라미터: convertDb, templateParam */
	@PostMapping("/create-table-ddl")
	public ResponseResult<?> createTableDDL(PreferencesRequestDTO preferencesInfo,
			@RequestParam(value = "convertDb", required = true) String convertDb,
			@RequestParam(value = "templateParam", required = true) String templateParam) throws Exception {
		return VarsqlUtils.getResponseResultItemList(databaseSourceGenImpl.createTableDDL(preferencesInfo, convertDb, templateParam));
	}
}
