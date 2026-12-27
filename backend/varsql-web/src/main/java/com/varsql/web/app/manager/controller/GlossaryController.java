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
import java.io.IOException;
import java.io.InputStream;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.web.app.manager.service.GlossaryExcel;

/**
 * 용어 사전 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/glossary).
 */
@RestController
@RequestMapping("/api/manager/glossary")
@RequiredArgsConstructor
public class GlossaryController {

	/** 올릴 수 있는 엑셀 파일 크기(5MB) */
	private static final long MAX_UPLOAD_BYTES = 5L * 1024 * 1024;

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

	/** 엑셀 올리기용 템플릿(xlsx) */
	@GetMapping("/template")
	public ResponseEntity<byte[]> template() throws IOException {
		return ResponseEntity.ok()
				.header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"glossary-template.xlsx\"")
				.contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
				.body(GlossaryExcel.template());
	}

	/**
	 * 엑셀로 용어 올리기(multipart file). 첫 시트의 2행부터 A 용어, B 영문, C 약어, D 설명.
	 * body.item : inserted, updated, errors[{row, field, code, value}], errorsTruncated, tooManyRows. errors 가 있으면 저장하지 않았다.
	 */
	@PostMapping("/upload")
	public ResponseResult<?> upload(@RequestParam("file") MultipartFile file) throws Exception {
		if (file == null || file.isEmpty()) {
			return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_EMPTY, null, "select file");
		}
		if (file.getSize() > MAX_UPLOAD_BYTES) {
			return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_IMPORT_ERROR, null, "file is too large (max 5MB)");
		}

		GlossaryExcel.ParseResult parsed;
		try (InputStream input = file.getInputStream()) {
			parsed = GlossaryExcel.parse(input);
		} catch (IOException e) {
			return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_IMPORT_ERROR, null, "not a readable excel file");
		}
		return VarsqlUtils.getResponseResultItemOne(glossaryServiceImpl.uploadGlossary(parsed));
	}
}
