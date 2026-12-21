package com.varsql.web.common.controller;

import java.io.File;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;
import com.daracl.common.utils.StringUtils;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.model.entity.db.DBTypeDriverFileEntity;
import com.varsql.web.model.entity.execution.ExecutionHistoryEntity;
import com.varsql.web.repository.app.FileInfoEntityRepository;
import com.varsql.web.repository.db.DBTypeDriverFileEntityRepository;
import com.varsql.web.repository.execution.ExecutionHistoryEntityRepository;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 파일 다운로드 REST API.
 *
 * 2026. 12. 19. varsql REST 전환.
 * <ul>
 * <li>GET /api/files/{fileId}/download, GET /api/files/download?contId= : 본인 파일(관리자는 전체)</li>
 * <li>GET /api/admin/driver-files/{fileId}/download : jdbc 드라이버 파일(관리자)</li>
 * <li>GET /api/manager/backup-files/{histSeq}/download : 백업 결과 파일(매니저 / 관리자)</li>
 * </ul>
 * 이전에는 로그인 사용자 누구나 fileId 로 다른 사용자의 파일과 드라이버 파일을 받을 수 있었고,
 * contId 조회는 fileId 값으로 찾아서 동작하지 않았다.
 * 파일이 없거나 권한이 없으면 {header, body} JSON 으로 응답한다.
 */
@RestController
@RequiredArgsConstructor
public class FileDownloadController {

	private final FileInfoEntityRepository fileInfoEntityRepository;

	private final DBTypeDriverFileEntityRepository dbTypeDriverFileEntityRepository;

	private final ExecutionHistoryEntityRepository executionHistoryEntityRepository;

	/** 본인 파일이거나 관리자 */
	private boolean isDownloadable(FileInfoEntity entity) {
		return SecurityUtil.isAdmin() || SecurityUtil.userViewId().equals(entity.getRegId());
	}

	@GetMapping("/api/files/{fileId}/download")
	public void fileDownload(@PathVariable("fileId") String fileId, HttpServletRequest req, HttpServletResponse res) throws Exception {
		FileInfoEntity fie = fileInfoEntityRepository.findByFileId(fileId);

		if(fie == null || !isDownloadable(fie)) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		FileServiceUtils.fileDownload(req, res, fie.getFileName(), new FileInfoEntity[] {fie});
	}

	/** 같은 묶음(contId)의 파일. 여러 개면 zip. 파라미터: contId, downFileName */
	@GetMapping("/api/files/download")
	public void contFileDownload(@RequestParam(value = "contId") String contId
			, @RequestParam(value = "downFileName", required = false) String downFileName
			, HttpServletRequest req, HttpServletResponse res) throws Exception {

		List<FileInfoEntity> fileList = new ArrayList<>();
		if(!StringUtils.isBlank(contId)) {
			fileList = fileInfoEntityRepository.findByFileContId(contId).stream().filter(this::isDownloadable).collect(Collectors.toList());
		}

		if (fileList.size() < 1) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		String fileName = fileList.size() == 1 ? fileList.get(0).getFileName()
				: (StringUtils.isBlank(downFileName) ? "downloadFile" : downFileName) + ".zip";

		FileServiceUtils.fileDownload(req, res, fileName, fileList.toArray(new FileInfoEntity[0]));
	}

	@GetMapping("/api/admin/driver-files/{fileId}/download")
	public void driverFileDownload(@PathVariable("fileId") String fileId, HttpServletRequest req, HttpServletResponse res) throws Exception {
		DBTypeDriverFileEntity fie = dbTypeDriverFileEntityRepository.findByFileId(fileId);

		if (fie == null) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		FileServiceUtils.fileDownload(req, res, fie.getFileName(), new DBTypeDriverFileEntity[] {fie});
	}

	@GetMapping("/api/manager/backup-files/{histSeq}/download")
	public void backupFileDownload(@PathVariable("histSeq") long histSeq, HttpServletRequest req, HttpServletResponse res) throws Exception {
		if(!(SecurityUtil.isManager() || SecurityUtil.isAdmin())) {
			VarsqlUtils.writeJson(res, VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN));
			return ;
		}

		ExecutionHistoryEntity she = histSeq > 0 ? executionHistoryEntityRepository.findByHistSeq(histSeq) : null;

		// 이전에는 이력이 없을 때 null 확인 전에 값을 읽어 NPE 가 났다
		if (she == null || StringUtils.isBlank(she.getCustomInfo())) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		Map customInfoMap = DaraclUtils.jsonStringToObject(she.getCustomInfo(), HashMap.class);

		if(!customInfoMap.containsKey("filePath")) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		File downloadFile = new File(customInfoMap.get("filePath").toString());
		FileServiceUtils.fileDownload(req, res, downloadFile.getName(), downloadFile);
	}
}
