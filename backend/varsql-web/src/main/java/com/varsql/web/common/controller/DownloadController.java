package com.varsql.web.common.controller;

import java.io.File;
import java.io.OutputStream;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.varsql.core.common.code.VarsqlFileType;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.util.DataExportUtil;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.file.DownloadInfo;
import com.varsql.web.model.entity.FileBaseEntity;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.ValidateUtils;
import com.varsql.web.util.VarsqlUtils;

/**
 * 텍스트 다운로드 / 게시글 본문 이미지 보기 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/files).
 */
@RestController
@RequestMapping("/api/files")
public class DownloadController {

	private final Logger logger = LoggerFactory.getLogger(DownloadController.class);

	/** 이미지 id: yyyyMM + 저장 파일명. 경로 구분자 / 상위 경로가 들어가지 않도록 허용 문자를 제한한다 */
	private static final Pattern IMAGE_ID_PATTERN = Pattern.compile("^\\d{6}[A-Za-z0-9_\\-]+(\\.[A-Za-z0-9]+)?$");

	/** 화면 내용(그리드 등)을 파일로 내려받기. 파라미터: exportType, fileName, content */
	@PostMapping("/text-download")
	public void gridDownload(DownloadInfo downloadInfo, HttpServletRequest req ,HttpServletResponse res) throws Exception {
		VarsqlFileType exportType = downloadInfo.getExportType();

		String downloadName = downloadInfo.getFileName() !=null && !"".equals(downloadInfo.getFileName().trim()) ? downloadInfo.getFileName() : "varsql-download" ;
		downloadName = exportType.concatExtension(ValidateUtils.getValidFileName(downloadName));

		try(OutputStream os = res.getOutputStream()) {
			VarsqlUtils.setResponseDownAttr(res, req, java.net.URLEncoder.encode(downloadName,VarsqlConstants.CHAR_SET));
			DataExportUtil.toTextWrite(downloadInfo.getContent(), os);
		}catch(Exception e) {
			logger.error("grid download error : {}", e.getMessage() ,e);
		}
	}

	/** 게시글 본문 이미지 */
	@GetMapping("/images/{fileId}")
	public ResponseEntity<Resource> imgView(@PathVariable("fileId") String fileId) {
		File file = imageFile(fileId);

		if (file != null && file.isFile()) {
			Resource resource = new FileSystemResource(file.getAbsolutePath());
		    return ResponseEntity.ok()
		            .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + resource.getFilename() + "\"")
		            .body(resource);
		}
	    return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
	}

	private File imageFile(String fileId) {
		if(fileId == null || !IMAGE_ID_PATTERN.matcher(fileId).matches()) {
			return null;
		}

		String yyyy = fileId.substring(0, 4);
		String mm = fileId.substring(4, 6);
		String id = fileId.substring(6);

		FileBaseEntity fbe = new FileBaseEntity();
		fbe.setFilePath(String.format("%s/%s/%s/%s", UploadFileType.BOARD_CONTENT_IMAGE.getSavePathRoot(), yyyy, mm, id));
		return FileServiceUtils.getFileInfoToFile(fbe);
	}
}
