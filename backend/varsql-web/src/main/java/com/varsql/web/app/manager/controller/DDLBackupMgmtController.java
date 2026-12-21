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
import com.varsql.web.app.manager.service.DDLBackupMgmtServiceImpl;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * DDL 백업 작업 REST API (매니저). 상세 / 삭제 / 실행 제어 / 이력은 /api/manager/jobs.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/ddl-backups).
 */
@RestController
@RequestMapping("/api/manager/ddl-backups")
@RequiredArgsConstructor
public class DDLBackupMgmtController {

	private final DDLBackupMgmtServiceImpl ddlBackupMgmtServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) {
		return ddlBackupMgmtServiceImpl.findDataBackupJobList(HttpUtils.getSearchParameter(req));
	}

	/** 백업 대상 객체 유형. 파라미터: vconnid */
	@GetMapping("/objects")
	public ResponseResult<?> dataObjectList(@RequestParam(value = "vconnid", required = true) String vconnid) {
		return ddlBackupMgmtServiceImpl.dataObjectList(vconnid);
	}

	/** 작업 저장(jobUid 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid JobRequestDTO jobRequestDTO, BindingResult result) {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return ddlBackupMgmtServiceImpl.save(jobRequestDTO);
	}
}
