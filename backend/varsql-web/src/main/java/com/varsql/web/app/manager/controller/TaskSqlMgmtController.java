package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.TaskSqlMgmtService;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.dto.task.TaskSqlRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * sql 작업 관리 REST API (매니저). DB 목록은 /api/manager/common/database-options.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/tasks/sql).
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/manager/tasks/sql")
public class TaskSqlMgmtController {

	private final TaskSqlMgmtService taskSqlMgmtService;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return taskSqlMgmtService.list(HttpUtils.getSearchParameter(req));
	}

	/** 저장(taskId 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid TaskSqlRequestDTO dto, BindingResult result) throws Exception {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return taskSqlMgmtService.save(dto);
	}

	@DeleteMapping("/{taskId}")
	public ResponseResult<?> remove(@PathVariable("taskId") String taskId) throws Exception {
		return taskSqlMgmtService.remove(taskId);
	}

	@PostMapping("/{taskId}/copy")
	public ResponseResult<?> copy(@PathVariable("taskId") String taskId) throws Exception {
		return taskSqlMgmtService.copyInfo(taskId);
	}

	/** 실행. 파라미터: requid$$ */
	@PostMapping("/{taskId}/execute")
	public ResponseResult<?> execute(@PathVariable("taskId") String taskId
			, @RequestParam(value = HttpParamConstants.REQ_UID, required = false) String requestUid) throws Exception {
		return taskSqlMgmtService.execute(taskId, requestUid);
	}

	@GetMapping("/{taskId}/history")
	public ResponseResult<?> history(@PathVariable("taskId") String taskId, HttpServletRequest req){
		return taskSqlMgmtService.findHistory(taskId, HttpUtils.getSearchParameter(req));
	}
}
