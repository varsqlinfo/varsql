package com.varsql.web.app.manager.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.manager.service.DbDiffServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * DB 비교 REST API (매니저). DB 목록은 /api/manager/common/database-options.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/diff).
 */
@RestController
@RequestMapping("/api/manager/diff")
@RequiredArgsConstructor
public class DbDiffController {

	private final DbDiffServiceImpl dbDiffServiceImpl;

	/** 비교 대상 객체 유형. 파라미터: vconnid. body.metadata.schemaInfo */
	@GetMapping("/object-types")
	public ResponseResult<?> objectType(@RequestParam(value = "vconnid", required = true) String vconnid) throws Exception {
		return dbDiffServiceImpl.objectTypeList(vconnid);
	}
}
