package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.DataBackupMgmtServiceImpl;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 데이터 백업 작업 REST API (매니저). 상세 / 삭제 / 실행 제어 / 이력은 /api/manager/jobs.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/data-backups).
 */
@RestController
@RequestMapping("/api/manager/data-backups")
@RequiredArgsConstructor
public class DataBackupMgmtController {

	private final DataBackupMgmtServiceImpl dataBackupMgmtServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) {
		return dataBackupMgmtServiceImpl.findDataBackupJobList(HttpUtils.getSearchParameter(req));
	}

	/** 백업 대상 테이블 목록. 파라미터: vconnid, schema */
	@GetMapping("/objects")
	public ResponseResult<?> dataObjectList(@RequestParam(value = "vconnid", required = true) String vconnid,
			@RequestParam(value = "schema", required = true) String schema) {
		return dataBackupMgmtServiceImpl.dataObjectList(vconnid, schema);
	}

	/** 스키마 목록. 파라미터: vconnid */
	@GetMapping("/schemas")
	public ResponseResult<?> schemaList(@RequestParam(value = "vconnid", required = true) String vconnid) {
		return dataBackupMgmtServiceImpl.schemaList(vconnid);
	}

	/** 작업 저장(jobUid 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid JobRequestDTO jobRequestDTO, BindingResult result) {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return dataBackupMgmtServiceImpl.save(jobRequestDTO);
	}
}
