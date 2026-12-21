package com.varsql.web.common.controller.fileupload;

import java.io.IOException;
import java.util.Iterator;
import java.util.List;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.web.common.service.FileUploadService;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 파일 업로드 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/files).
 */
@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
public class FileUploadController {

	private final FileUploadService fileUploadService;

	/** 파일 업로드(multipart). 파라미터: div, fileContId, 파일 */
	@PostMapping
	public ResponseResult<?> fileUploads(@RequestParam(name = "div", required = true) String div
    		, @RequestParam(name="fileContId" , defaultValue = "") String paramFileContId
    		, MultipartHttpServletRequest mtfRequest) throws IOException {

		List<FileInfoEntity> uploadFiles = fileUploadService.uploadFiles(mtfRequest, UploadFileType.getDivType(div), paramFileContId);

        if(uploadFiles.size() > 0) {
        	return ResponseResult.list(uploadFiles);
    	}
		return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_EMPTY, null, "select file");
	}

	/** 게시글 본문 이미지 업로드(multipart). body.item.fileContId 가 이미지 보기 id(/api/files/images/{id}) */
	@PostMapping("/images")
	public ResponseResult<?> imgFileUpload(MultipartHttpServletRequest mtfRequest) throws IOException {
		Iterator<String> fileNameIter = mtfRequest.getFileNames();

		FileInfoEntity uploadFile = null;
		while (fileNameIter.hasNext()) {
			List<MultipartFile> files = mtfRequest.getFiles(fileNameIter.next());

			if (files.size() > 0) {
				uploadFile = fileUploadService.onlySaveFile(UploadFileType.BOARD_CONTENT_IMAGE, files.get(0), "", false);
			}
		}

		if(uploadFile == null) {
			return VarsqlUtils.failResult(VarsqlAppCode.COMM_FILE_EMPTY, null, "select file");
		}

		String viewId = uploadFile.getFilePath().replaceFirst(UploadFileType.BOARD_CONTENT_IMAGE.getSavePathRoot(), "");
		viewId = viewId.replaceAll("/", "");
		uploadFile.setFileContId(viewId);
		return ResponseResult.item(uploadFile);
	}
}
