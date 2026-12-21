package com.varsql.web.app.user.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.user.service.DetailViewServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * 상세 보기(배치 실행 이력) REST API. 쪽지 / 알림의 배치 결과 상세에서 쓴다.
 *
 * 2026. 12. 19. varsql REST 전환(/api/user/batch-histories).
 */
@RestController
@RequestMapping("/api/user/batch-histories")
@RequiredArgsConstructor
public class DetailViewController {

	private final DetailViewServiceImpl executionHistoryServiceImpl;

	@GetMapping("/{histSeq}")
	public ResponseResult<?> batchHistoryDetail(@PathVariable(required = true, name="histSeq") long histSeq) throws Exception {
		return executionHistoryServiceImpl.executionHistoryDetail(histSeq);
	}
}
