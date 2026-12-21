package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.TaskJobServiceImpl;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 작업(task) 스케줄 REST API (매니저). 상세 / 삭제 / 실행 제어 / 이력은 /api/manager/jobs.
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/task-jobs).
 */
@RestController
@RequestMapping("/api/manager/task-jobs")
@RequiredArgsConstructor
public class TaskJobMgmtController {

	private final TaskJobServiceImpl taskJobServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) {
		return taskJobServiceImpl.findJobList(HttpUtils.getSearchParameter(req));
	}

	/** 저장(jobUid 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid JobRequestDTO jobRequestDTO, BindingResult result) {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return taskJobServiceImpl.save(jobRequestDTO);
	}

	/** 스케줄에 넣을 작업(task) 목록 */
	@GetMapping("/tasks")
	public ResponseResult<?> taskList(HttpServletRequest req) {
		return taskJobServiceImpl.taskList(HttpUtils.getSearchParameter(req));
	}
}
