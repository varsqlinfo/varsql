package com.varsql.web.app.manager.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.EnumCommon;
import com.daracl.common.utils.HttpUtils;
import com.varsql.core.task.TaskConstants.DATA_WRITE_TYPE;
import com.varsql.core.task.TaskConstants.DB_READ_TYPE;
import com.varsql.core.task.TaskConstants.SOURCE_TYPE;
import com.varsql.core.task.TaskConstants.TRANSFER_TYPE;
import com.varsql.web.app.manager.service.TaskDataMigMgmtService;
import com.varsql.web.dto.task.TaskTransferRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 데이터 이관 작업 관리 REST API (매니저). DB 목록은 /api/manager/common/database-options.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/tasks/data-migration).
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/manager/tasks/data-migration")
public class TaskDataMigMgmtController {

	private final TaskDataMigMgmtService taskDataMigMgmtService;

	/** 화면 선택 항목(기존 화면 모델의 transferTypes, sourceTypes, sourceReadTypes, targetTypes) */
	@GetMapping("/options")
	public ResponseResult<?> options() throws Exception {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("transferTypes", EnumCommon.toList(TRANSFER_TYPE.values()));
		item.put("sourceTypes", EnumCommon.toList(SOURCE_TYPE.values()));
		item.put("sourceReadTypes", EnumCommon.toList(DB_READ_TYPE.values()));
		item.put("targetTypes", EnumCommon.toList(DATA_WRITE_TYPE.values()));
		return ResponseResult.item(item);
	}

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return taskDataMigMgmtService.list(HttpUtils.getSearchParameter(req));
	}

	/** 저장(taskId 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid TaskTransferRequestDTO dto, BindingResult result) throws Exception {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return taskDataMigMgmtService.save(dto);
	}

	@DeleteMapping("/{taskId}")
	public ResponseResult<?> remove(@PathVariable("taskId") String taskId) throws Exception {
		return taskDataMigMgmtService.remove(taskId);
	}

	@PostMapping("/{taskId}/copy")
	public ResponseResult<?> copy(@PathVariable("taskId") String taskId) throws Exception {
		return taskDataMigMgmtService.copyInfo(taskId);
	}

	/** 실행. 파라미터: requid$$ 등(기존과 같이 요청 파라미터 전체를 넘긴다) */
	@PostMapping("/{taskId}/execute")
	public ResponseResult<?> execute(@PathVariable("taskId") String taskId, HttpServletRequest req) throws Exception {
		return taskDataMigMgmtService.execute(taskId, HttpUtils.getServletRequestParam(req), req);
	}

	@GetMapping("/{taskId}/history")
	public ResponseResult<?> history(@PathVariable("taskId") String taskId, HttpServletRequest req){
		return taskDataMigMgmtService.findHistory(taskId, HttpUtils.getSearchParameter(req));
	}
}
