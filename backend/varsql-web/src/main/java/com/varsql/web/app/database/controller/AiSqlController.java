package com.varsql.web.app.database.controller;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.ai.sql.AiSqlService;
import com.varsql.web.dto.ai.AiSqlRequestDTO;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 사용자 SQL 화면의 AI SQL 채팅 API. 접속 db(conuid)는 로그인 사용자가 열 수 있는 것만 쓴다.
 * 대화는 사용자 + 접속 db 단위로 저장한다(VTAI_CHAT_MESSAGE).
 */
@RestController
@RequestMapping("/api/databases/{conuid}/ai")
@RequiredArgsConstructor
public class AiSqlController {

	private final AiSqlService aiSqlService;

	/** 모델 선택지(지금 호출할 수 있는 SQL 용 모델) */
	@GetMapping("/models")
	public ResponseResult<?> models(AiSqlRequestDTO dto) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.modelOptions());
	}

	/** 자연어 질문으로 SQL 생성 */
	@PostMapping("/sql/generate")
	public ResponseResult<?> generate(AiSqlRequestDTO dto) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.process(AiSqlService.KIND_GENERATE, SecurityUtil.userViewId(), dto));
	}

	/** 기존 SQL 수정 */
	@PostMapping("/sql/refine")
	public ResponseResult<?> refine(AiSqlRequestDTO dto) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.process(AiSqlService.KIND_REFINE, SecurityUtil.userViewId(), dto));
	}

	/** SQL 실행 오류 수정 */
	@PostMapping("/sql/fix")
	public ResponseResult<?> fix(AiSqlRequestDTO dto) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.process(AiSqlService.KIND_FIX, SecurityUtil.userViewId(), dto));
	}

	/** 대화 이력 한 쪽. cursor 가 없으면 최신 쪽 */
	@GetMapping("/messages")
	public ResponseResult<?> messages(AiSqlRequestDTO dto, @RequestParam(value = "limit", required = false) Integer limit,
			@RequestParam(value = "cursor", required = false) String cursor) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.messages(SecurityUtil.userViewId(), dto, limit, cursor));
	}

	/** 대화 초기화. 처리 중인 요청이 있으면 -1 */
	@DeleteMapping("/messages")
	public ResponseResult<?> reset(AiSqlRequestDTO dto) {
		return VarsqlUtils.getResponseResultItemOne(aiSqlService.reset(SecurityUtil.userViewId(), dto));
	}
}
