package com.varsql.web.app.admin.controller;

import java.util.Arrays;
import java.util.List;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.admin.service.CommonCodeServiceImpl;
import com.varsql.web.dto.code.CommonCodeRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 공통코드 관리 REST API (관리자). 코드와 하위 코드를 등록 · 수정 · 삭제하고 순서를 바꾼다.
 *
 * 2026. 12. 30. 새 기능(/api/admin/codes).
 */
@RestController
@RequestMapping("/api/admin/codes")
@RequiredArgsConstructor
public class CommonCodeController {

	private final CommonCodeServiceImpl commonCodeServiceImpl;

	@GetMapping
	public ResponseResult<?> list() {
		return commonCodeServiceImpl.list();
	}

	@PostMapping
	public ResponseResult<?> create(@Valid CommonCodeRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return commonCodeServiceImpl.create(dto);
	}

	@PutMapping("/{codeId}")
	public ResponseResult<?> update(@PathVariable("codeId") String codeId, @Valid CommonCodeRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return commonCodeServiceImpl.update(codeId, dto);
	}

	@DeleteMapping("/{codeId}")
	public ResponseResult<?> delete(@PathVariable("codeId") String codeId) {
		return commonCodeServiceImpl.delete(codeId);
	}

	/** 같은 상위 코드 안의 순서 바꾸기. codeIds : 새 순서의 CODE_ID(쉼표로 구분) */
	@PostMapping("/order")
	public ResponseResult<?> order(@RequestParam(value = "grpCodeId", required = false) String grpCodeId,
			@RequestParam("codeIds") String codeIds) {
		List<String> ids = Arrays.stream(codeIds.split(",")).map(String::trim).filter(id -> !id.isEmpty()).toList();
		return commonCodeServiceImpl.order(grpCodeId, ids);
	}
}
