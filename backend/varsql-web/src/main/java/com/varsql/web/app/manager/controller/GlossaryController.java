package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.GlossaryServiceImpl;
import com.varsql.web.dto.user.GlossaryRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 용어 사전 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/glossary).
 */
@RestController
@RequestMapping("/api/manager/glossary")
@RequiredArgsConstructor
public class GlossaryController {

	private final GlossaryServiceImpl glossaryServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return glossaryServiceImpl.selectGlossaryList(HttpUtils.getSearchParameter(req));
	}

	/** 등록. 파라미터: word, wordEn, wordAbbr, wordDesc */
	@PostMapping
	public ResponseResult<?> save(@Valid GlossaryRequestDTO glossaryInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return glossaryServiceImpl.saveGlossaryInfo(glossaryInfo);
	}

	/** 수정. wordIdx 는 경로 값이 DTO 로 바인딩된다 */
	@PutMapping("/{wordIdx}")
	public ResponseResult<?> update(@Valid GlossaryRequestDTO glossaryInfo, BindingResult result) throws Exception {
		return save(glossaryInfo, result);
	}

	@DeleteMapping("/{wordIdx}")
	public ResponseResult<?> delete(@PathVariable("wordIdx") String wordIdx) throws Exception {
		return glossaryServiceImpl.deleteGlossaryInfo(wordIdx);
	}
}
