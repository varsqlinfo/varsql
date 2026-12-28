package com.varsql.web.app.admin.controller;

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
import com.varsql.web.app.admin.service.ContentTemplateServiceImpl;
import com.varsql.web.dto.template.ContentTemplateRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

/**
 * 내용 템플릿 관리 REST API (관리자). 메일 등으로 보내는 제목 · 본문을 등록하고 고친다.
 *
 * 2026. 12. 28. 새 기능(/api/admin/content-templates).
 */
@RestController
@RequestMapping("/api/admin/content-templates")
@RequiredArgsConstructor
public class ContentTemplateController {

	private final ContentTemplateServiceImpl contentTemplateServiceImpl;

	@GetMapping
	public ResponseResult<?> list() {
		return contentTemplateServiceImpl.list();
	}

	@GetMapping("/{templateId}")
	public ResponseResult<?> detail(@PathVariable("templateId") String templateId) {
		return contentTemplateServiceImpl.detail(templateId);
	}

	@PostMapping
	public ResponseResult<?> create(@Valid ContentTemplateRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return contentTemplateServiceImpl.create(dto);
	}

	@PutMapping("/{templateId}")
	public ResponseResult<?> update(@PathVariable("templateId") String templateId, @Valid ContentTemplateRequestDTO dto, BindingResult result) {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return contentTemplateServiceImpl.update(templateId, dto);
	}

	@DeleteMapping("/{templateId}")
	public ResponseResult<?> delete(@PathVariable("templateId") String templateId) {
		return contentTemplateServiceImpl.delete(templateId);
	}

	/** 저장하지 않은 제목 · 본문에 예시 값(otpCode, expiresMinutes)을 넣어 본다 */
	@PostMapping("/preview")
	public ResponseResult<?> preview(@RequestParam(value = "sendSubject", required = false) String subject,
			@RequestParam(value = "templateCont", required = false) String content) {
		return contentTemplateServiceImpl.preview(subject, content);
	}
}
