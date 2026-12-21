package com.varsql.web.app.database.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.ui.ModelMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.database.service.ExportServiceImpl;
import com.varsql.web.constants.PreferencesConstants;
import com.varsql.web.dto.db.DBMetadataRequestDTO;
import com.varsql.web.dto.user.PreferencesRequestDTO;

import lombok.RequiredArgsConstructor;

/**
 * 내보내기(테이블 명세서, DDL, 테이블 데이터) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/export).
 * 화면 정보는 기존 서비스가 화면 모델에 채우던 값을 그대로 body.item 으로 내려준다(서비스 로직 유지).
 */
@RestController
@RequestMapping("/api/databases/{conuid}/export")
@RequiredArgsConstructor
public class ExportController {

	private final ExportServiceImpl exportServiceImpl;

	/** 테이블 명세서 화면 정보. body.item: currentSchemaName, userSettingInfo, columnInfo, schemaList */
	@GetMapping("/spec")
	public ResponseResult<?> specMain(PreferencesRequestDTO preferencesInfo) throws Exception {
		ModelMap model = new ModelMap();
		preferencesInfo.setPrefKey(PreferencesConstants.PREFKEY.TABLE_EXPORT.key());
		exportServiceImpl.selectExportConfigInfo(preferencesInfo, model);
		return ResponseResult.item(model);
	}

	/** 명세서 대상 테이블 목록. 파라미터: schema ... */
	@GetMapping("/spec/tables")
	public ResponseResult<?> tableList(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		return exportServiceImpl.selectExportTableInfo(dbMetadataRequestDTO);
	}

	/** 명세서 파일 다운로드. 파라미터: schema, exportInfo ... */
	@PostMapping("/spec/download")
	public void tableExport(PreferencesRequestDTO preferencesInfo,
			@RequestParam(value = "schema", required = true) String schema,
			HttpServletRequest req,  HttpServletResponse res) throws Exception {
		exportServiceImpl.tableSpecExport(preferencesInfo, schema, req, res);
	}

	/** DDL 내보내기 화면 정보. body.item: exportServiceMenu, schemaList, currentSchemaName */
	@GetMapping("/ddl")
	public ResponseResult<?> ddlMain(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		ModelMap model = new ModelMap();
		exportServiceImpl.ddlMainInfo(dbMetadataRequestDTO, model);
		return ResponseResult.item(model);
	}

	/** DDL 대상 객체 정보. 파라미터: schema, 객체 유형별 선택값 ... */
	@GetMapping("/ddl/objects")
	public ResponseResult<?> objInfo(DBMetadataRequestDTO dbMetadataRequestDTO, HttpServletRequest req) throws Exception {
		dbMetadataRequestDTO.setCustom(HttpUtils.getServletRequestParam(req));
		return  exportServiceImpl.selectExportDbObjectInfo(dbMetadataRequestDTO);
	}

	/** DDL 파일 다운로드 */
	@PostMapping("/ddl/download")
	public void ddlExport(PreferencesRequestDTO preferencesInfo, @RequestParam(value = "schema", required = true) String schema, HttpServletRequest req, HttpServletResponse res) throws Exception {
		exportServiceImpl.ddlExport(preferencesInfo, schema, req, res);
	}

	/** 테이블 데이터 내보내기 화면 정보. body.item: currentSchemaName, userSettingInfo, columnInfo, schemaList */
	@GetMapping("/table-data")
	public ResponseResult<?> tableDataExport(PreferencesRequestDTO preferencesInfo) throws Exception {
		ModelMap model = new ModelMap();
		preferencesInfo.setPrefKey(PreferencesConstants.PREFKEY.TABLE_DATA_EXPORT.key());
		exportServiceImpl.selectExportConfigInfo(preferencesInfo, model);
		return ResponseResult.item(model);
	}

	/** 테이블 데이터 내보내기 실행. 결과: 다운로드 정보 */
	@PostMapping("/table-data/download")
	public ResponseResult<?> downloadTableData(PreferencesRequestDTO preferencesInfo, HttpServletRequest req,
			HttpServletResponse response) throws Exception {
		return exportServiceImpl.downloadTableData(preferencesInfo, req, response);
	}
}
