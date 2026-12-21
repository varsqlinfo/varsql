package com.varsql.web.app.admin.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.web.app.admin.service.ManagerMgmtServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * 매니저 권한 / DB 매니저 지정 REST API (관리자).
 *
 * 2026. 12. 19. varsql REST 전환(/api/admin/managers).
 */
@RestController
@RequestMapping("/api/admin/managers")
@RequiredArgsConstructor
public class ManagerMgmtController {

	private final ManagerMgmtServiceImpl managerMgmtServiceImpl;

	/** 일반 사용자 목록(매니저 지정 후보) */
	@GetMapping("/candidates")
	public ResponseResult<?> userList(HttpServletRequest req) throws Exception {
		return managerMgmtServiceImpl.searchRoleUserList(AuthorityTypeImpl.USER , HttpUtils.getSearchParameter(req));
	}

	/** 매니저 목록 */
	@GetMapping
	public ResponseResult<?> managerlist(HttpServletRequest req) throws Exception {
		return managerMgmtServiceImpl.searchRoleUserList(AuthorityTypeImpl.MANAGER , HttpUtils.getSearchParameter(req));
	}

	/** 매니저 권한 변경. 파라미터: mode(add, del) */
	@PutMapping("/{viewid}/role")
	public ResponseResult<?> managerRoleMgmt(@PathVariable("viewid") String viewid
			, @RequestParam(value = "mode", required = true, defaultValue = "del") String mode) throws Exception {
		return managerMgmtServiceImpl.updateManagerRole(mode , viewid);
	}

	/** DB 별 매니저 목록 */
	@GetMapping("/databases/{vconnid}")
	public ResponseResult<?> dbManagerList(@PathVariable("vconnid") String vconnid) throws Exception {
		return managerMgmtServiceImpl.findDatabaseManager(vconnid);
	}

	/** DB 매니저 지정 변경. 파라미터: selectItem(쉼표 구분 viewid), mode(add, del) */
	@PutMapping("/databases/{vconnid}")
	public ResponseResult<?> dbManagerMapping(@PathVariable("vconnid") String vconnid
			,@RequestParam(value = "selectItem", required = true) String selectItem
			,@RequestParam(value = "mode", required = true , defaultValue = "del") String mode) throws Exception {
		return managerMgmtServiceImpl.updateDbManager(selectItem, vconnid, mode);
	}
}
