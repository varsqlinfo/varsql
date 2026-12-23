package com.varsql.web.app.admin.controller;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.admin.service.AiPromptServiceImpl;
import com.varsql.web.dto.ai.AiPromptRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * AI 프롬프트 관리 REST API (관리자). SQL 생성 때 모델에게 보내는 글을 등록하고, 버전 이력을 보고, 게시한다.
 *
 * 2026. 12. 23. 새 기능(/api/admin/ai/prompts).
 */
@RestController
@RequestMapping("/api/admin/ai/prompts")
@RequiredArgsConstructor
public class AiPromptController {

	private final AiPromptServiceImpl aiPromptServiceImpl;

	/** 목록(전체). 파라미터: searchValue(이름 / 설명), promptType(없으면 전체) */
	@GetMapping
	public ResponseResult<?> list(@RequestParam(value = "searchValue", required = false) String searchValue,
			@RequestParam(value = "promptType", required = false) String promptType) {
		return aiPromptServiceImpl.list(searchValue, promptType);
	}

	/** 기본값(resources/ai/sql-prompt_{언어}.md)의 언어별 내용 */
	@GetMapping("/defaults")
	public ResponseResult<?> defaults(@RequestParam("promptType") String promptType) {
		return aiPromptServiceImpl.defaults(promptType);
	}

	@GetMapping("/{promptId}")
	public ResponseResult<?> detail(@PathVariable("promptId") String promptId) {
		return aiPromptServiceImpl.detail(promptId);
	}

	/** 저장(promptId 가 있으면 수정). 내용이 바뀌었으면 새 버전을 쌓는다. publish=true 면 바로 게시한다 */
	@PostMapping
	public ResponseResult<?> save(@Valid AiPromptRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return aiPromptServiceImpl.save(dto);
	}

	@DeleteMapping("/{promptId}")
	public ResponseResult<?> delete(@PathVariable("promptId") String promptId) {
		return aiPromptServiceImpl.delete(promptId);
	}

	/** 게시. version 을 주지 않으면 마지막으로 저장한 버전 */
	@PostMapping("/{promptId}/publish")
	public ResponseResult<?> publish(@PathVariable("promptId") String promptId, @RequestParam(value = "version", required = false) Integer version) {
		return aiPromptServiceImpl.publish(promptId, version);
	}

	/** 버전 이력(최신 순, 내용 제외) */
	@GetMapping("/{promptId}/versions")
	public ResponseResult<?> versions(@PathVariable("promptId") String promptId) {
		return aiPromptServiceImpl.versions(promptId);
	}

	/** 버전 하나의 내용 */
	@GetMapping("/{promptId}/versions/{version}")
	public ResponseResult<?> version(@PathVariable("promptId") String promptId, @PathVariable("version") int version) {
		return aiPromptServiceImpl.version(promptId, version);
	}

	/** 이전 버전의 내용으로 새 버전을 만든다 */
	@PostMapping("/{promptId}/versions/{version}/restore")
	public ResponseResult<?> restore(@PathVariable("promptId") String promptId, @PathVariable("version") int version) {
		return aiPromptServiceImpl.restore(promptId, version);
	}
}
