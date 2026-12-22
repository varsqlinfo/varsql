package com.varsql.web.app.database.controller;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.StringUtils;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.web.app.database.service.FileImportExportServiceImpl;
import com.varsql.web.common.service.FileUploadService;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.file.FileImportInfo;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 파일 가져오기(sql, 데이터) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/files).
 * 가져오기 / 내보내기 메뉴 화면(데이터 없는 JSP)은 React 화면으로 대체한다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/files")
@RequiredArgsConstructor
public class FileImportExportController {

	private final Logger logger = LoggerFactory.getLogger(FileImportExportController.class);

	private final FileUploadService fileUploadService;

	private final FileImportExportServiceImpl fileImportExportServiceImpl;

	/** 파일 업로드(multipart). 파라미터: div, fileExtensions, fileContId, 파일 */
	@PostMapping("/upload")
	public ResponseResult<?> upload(
			@PathVariable("conuid") String conuid
			, @RequestParam(name = "div", required = true) String div
			, @RequestParam(name="fileExtensions" , required = true) String fileExtensions
    		, @RequestParam(name="fileContId" , defaultValue = "") String paramFileContId
    		, MultipartHttpServletRequest mtfRequest
			) throws IOException {

		String vconnid= SecurityUtil.getVconnid(conuid);

		// 허용한 확장자(fileExtensions, 쉼표 구분)의 파일만 받는다
		java.util.Set<String> allowed = new java.util.HashSet<>();
		for(String ext : fileExtensions.split(",")) {
			if(!ext.isBlank()) allowed.add(ext.trim().toLowerCase().replaceFirst("^\\.", ""));
		}
		for(org.springframework.web.multipart.MultipartFile file : mtfRequest.getFileMap().values()) {
			String name = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
			String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
			if(!allowed.isEmpty() && !allowed.contains(ext)) {
				return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "file extension not allowed : " + name, com.daracl.common.app.beans.api.ItemResponse.of("file"));
			}
		}

		List<FileInfoEntity> uploadFiles = fileUploadService.uploadFiles(mtfRequest, UploadFileType.getDivType(div), paramFileContId, vconnid);

        if(uploadFiles.size() > 0) {
        	return ResponseResult.list(uploadFiles);
    	}

		return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_EMPTY, null, "select file");
	}

	/** 업로드한 파일 가져오기 실행. 파라미터: fileIds, importType ... */
	@PostMapping("/import")
	public ResponseResult<?> fileImport(FileImportInfo fii, HttpServletRequest req) throws IOException {

		logger.debug(" import file info: {}" , fii);

		if(StringUtils.isBlank(fii.getFileIds())) {
			return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_EMPTY, null, "select file");
		}

		return fileImportExportServiceImpl.importFile(fii, req);
	}
}
