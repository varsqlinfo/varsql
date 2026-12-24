package com.varsql.web.app.manager.controller;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.SystemJobServiceImpl;
import com.varsql.web.dto.scheduler.JobRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 시스템이 등록하는 일정(백업 파일 정리 등)의 주기 관리. 관리자만 쓴다.
 * 실행 제어 · 이력 · 상세는 /api/manager/jobs/{jobUid} 를 같이 쓴다.
 */
@RestController
@RequestMapping("/api/manager/system-jobs")
@RequiredArgsConstructor
public class SystemJobMgmtController {

	private final SystemJobServiceImpl systemJobServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) {
		return systemJobServiceImpl.findJobList(HttpUtils.getSearchParameter(req));
	}

	/** 주기(cronExpression)와 설명 저장. jobUid 가 있어야 한다 */
	@PostMapping
	public ResponseResult<?> save(@Valid JobRequestDTO jobRequestDTO, BindingResult result) {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return systemJobServiceImpl.save(jobRequestDTO);
	}
}
