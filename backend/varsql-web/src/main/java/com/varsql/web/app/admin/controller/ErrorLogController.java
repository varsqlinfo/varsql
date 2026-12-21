package com.varsql.web.app.admin.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.admin.service.ErrorLogServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * 오류 로그 REST API (관리자).
 *
 * 2026. 12. 19. varsql REST 전환(/api/admin/error-logs).
 */
@RestController
@RequestMapping("/api/admin/error-logs")
@RequiredArgsConstructor
public class ErrorLogController {

	private final ErrorLogServiceImpl errorLogServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return errorLogServiceImpl.selectErrorList(HttpUtils.getSearchParameter(req));
	}
}
