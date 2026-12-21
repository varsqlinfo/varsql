package com.varsql.web.app.user.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.user.service.UserPreferencesServiceFileImpl;
import com.varsql.web.constants.UploadFileType;

import lombok.RequiredArgsConstructor;

/**
 * 내 가져오기 / 내보내기 파일 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/user/files). 본인 파일만 조회 / 삭제한다.
 */
@RestController
@RequestMapping("/api/user/files")
@RequiredArgsConstructor
public class UserPreferencesFileController {

	private final UserPreferencesServiceFileImpl userPreferencesServiceFileImpl;

	/** 파일 목록. 파라미터: fileType(import, export ...), vconnid, page, pageSize, searchValue */
	@GetMapping
	public ResponseResult<?> fileList(@RequestParam(value = "fileType", required = true) String fileType,
			@RequestParam(value = "vconnid", required = true) String vconnid, HttpServletRequest req) throws Exception {
		return userPreferencesServiceFileImpl.importFileList(UploadFileType.getDivType(fileType), vconnid, HttpUtils.getSearchParameter(req));
	}

	/** 파일 상세(zip 이면 포함 파일 목록) */
	@GetMapping("/{fileId}")
	public ResponseResult<?> detail(@PathVariable("fileId") String fileId) throws Exception {
		return userPreferencesServiceFileImpl.detail(fileId);
	}

	/** zip 안의 파일 내용. 파라미터: fileName */
	@GetMapping("/{fileId}/zip-entry")
	public ResponseResult<?> zipFileDetail(@PathVariable("fileId") String fileId, @RequestParam(value = "fileName", required = true) String fileName) throws Exception {
		return userPreferencesServiceFileImpl.zipFileDetail(fileId, fileName);
	}

	/** 파일 삭제. 파라미터: selectItem(쉼표로 구분한 fileId) */
	@DeleteMapping
	public ResponseResult<?> delete(@RequestParam(value = "selectItem", required = true) String selectItem){
		return userPreferencesServiceFileImpl.deleteFiles(selectItem);
	}
}
