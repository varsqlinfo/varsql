package com.varsql.web.app.user.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.user.service.UserPreferencesSqlFileServiceImpl;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.util.SecurityUtil;

import lombok.RequiredArgsConstructor;

/**
 * 내 저장 sql 관리 REST API (환경설정 화면).
 *
 * 2026. 12. 19. varsql REST 전환(/api/user/sql-files). 본인 sql 만 조회 / 삭제한다(서비스 조건).
 */
@RestController
@RequestMapping("/api/user/sql-files")
@RequiredArgsConstructor
public class UserPreferencesSqlFileController {

	private final UserPreferencesSqlFileServiceImpl userPreferencesSqlFileServiceImpl;

	/** 저장 sql 목록. 파라미터: vconnid, page, pageSize, searchValue */
	@GetMapping
	public ResponseResult<?> list(@RequestParam(value = "vconnid", required = true) String vconnid, HttpServletRequest req) {
		SearchParameter searchParameter = HttpUtils.getSearchParameter(req);
		searchParameter.addCustomParam(HttpParamConstants.UID, SecurityUtil.userViewId(req));
		return userPreferencesSqlFileServiceImpl.sqlFileList(vconnid, searchParameter);
	}

	/** 저장 sql 상세 */
	@GetMapping("/{sqlId}")
	public ResponseResult<?> detail(@PathVariable("sqlId") String sqlId) {
		return userPreferencesSqlFileServiceImpl.selectSqlFileDetail(sqlId);
	}

	/** 저장 sql 삭제. 파라미터: selectItem(쉼표로 구분한 sqlId) */
	@DeleteMapping
	public ResponseResult<?> delete(@RequestParam(value = "selectItem", required = true) String selectItem){
		return userPreferencesSqlFileServiceImpl.deleteSqlFiles(selectItem);
	}
}
