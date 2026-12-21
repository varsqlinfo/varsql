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
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.admin.service.AiMgmtServiceImpl;
import com.varsql.web.dto.ai.AiModelRequestDTO;
import com.varsql.web.dto.ai.AiProviderRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * AI 설정(Provider / Model) 관리 REST API (관리자).
 *
 * 2026. 12. 21. 새 기능(/api/admin/ai).
 */
@RestController
@RequestMapping("/api/admin/ai")
@RequiredArgsConstructor
public class AiMgmtController {

	private final AiMgmtServiceImpl aiMgmtServiceImpl;

	/** Provider 목록(페이지). 파라미터: searchValue, enabledYn(Y/N, 없으면 전체) */
	@GetMapping("/providers")
	public ResponseResult<?> providerList(@RequestParam(value = "enabledYn", required = false) String enabledYn, HttpServletRequest req) {
		return aiMgmtServiceImpl.providerList(HttpUtils.getSearchParameter(req), toBoolean(enabledYn));
	}

	/** Provider 선택 목록(전체, 정렬순서 순) */
	@GetMapping("/providers/names")
	public ResponseResult<?> providerNames() {
		return aiMgmtServiceImpl.providerNames();
	}

	@GetMapping("/providers/{providerId}")
	public ResponseResult<?> providerDetail(@PathVariable("providerId") String providerId) {
		return aiMgmtServiceImpl.providerDetail(providerId);
	}

	/** 저장(providerId 가 있으면 수정) */
	@PostMapping("/providers")
	public ResponseResult<?> providerSave(@Valid AiProviderRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return aiMgmtServiceImpl.saveProvider(dto);
	}

	/** 삭제. 모델이 남아 있으면 거부한다 */
	@DeleteMapping("/providers/{providerId}")
	public ResponseResult<?> providerDelete(@PathVariable("providerId") String providerId) {
		return aiMgmtServiceImpl.deleteProvider(providerId);
	}

	/** Model 목록(페이지). 파라미터: searchValue, providerId(없으면 전체), enabledYn(Y/N, 없으면 전체) */
	@GetMapping("/models")
	public ResponseResult<?> modelList(@RequestParam(value = "providerId", required = false) String providerId,
			@RequestParam(value = "enabledYn", required = false) String enabledYn, HttpServletRequest req) {
		return aiMgmtServiceImpl.modelList(providerId, HttpUtils.getSearchParameter(req), toBoolean(enabledYn));
	}

	@GetMapping("/models/{modelId}")
	public ResponseResult<?> modelDetail(@PathVariable("modelId") String modelId) {
		return aiMgmtServiceImpl.modelDetail(modelId);
	}

	/** 저장(modelId 가 있으면 수정. 수정할 때 providerId 는 바꾸지 않는다) */
	@PostMapping("/models")
	public ResponseResult<?> modelSave(@Valid AiModelRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return aiMgmtServiceImpl.saveModel(dto);
	}

	@DeleteMapping("/models/{modelId}")
	public ResponseResult<?> modelDelete(@PathVariable("modelId") String modelId) {
		return aiMgmtServiceImpl.deleteModel(modelId);
	}

	/** Y / N 이 아니면 조건 없음(null) */
	private static Boolean toBoolean(String yn) {
		if ("Y".equalsIgnoreCase(yn)) return Boolean.TRUE;
		if ("N".equalsIgnoreCase(yn)) return Boolean.FALSE;
		return null;
	}
}
