package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.ManagerCommonServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * 매니저 화면 공통 조회 REST API (DB, 사용자, 객체 목록).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/common).
 */
@RestController
@RequestMapping("/api/manager/common")
@RequiredArgsConstructor
public class ManagerCommonController {

	private final ManagerCommonServiceImpl managerCommonServiceImpl;

	/** 관리 대상 DB 목록 */
	@GetMapping("/databases")
	public ResponseResult<?> dbList(HttpServletRequest req) throws Exception {
		return managerCommonServiceImpl.selectdbList(HttpUtils.getSearchParameter(req));
	}

	/** 관리 대상 DB 전체 목록(페이징 없음, 화면 선택 상자용. 기존 화면 모델의 dbList) */
	@GetMapping("/database-options")
	public ResponseResult<?> dbOptions() throws Exception {
		return ResponseResult.list(managerCommonServiceImpl.selectdbList());
	}

	/** 사용자 목록 */
	@GetMapping("/users")
	public ResponseResult<?> userList(HttpServletRequest req) throws Exception {
		return managerCommonServiceImpl.selectUserList(HttpUtils.getSearchParameter(req));
	}

	/** 객체 메타 목록. 파라미터: vconnid, objectType, schema */
	@GetMapping("/objects/metadata")
	public ResponseResult<?> objectMetaList(@RequestParam(value = "vconnid", required = true) String vconnid
			,@RequestParam(value = "objectType" ,required = true) String objectType
			,@RequestParam(value = "schema" ,required = true) String schema) throws Exception {
		if(objectType == null || com.varsql.core.db.servicemenu.DBObjectType.getDBObjectType(objectType) == null) { // unknown object type -> 422
			return com.varsql.web.util.VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid objectType : " + objectType, com.daracl.common.app.beans.api.ItemResponse.of("objectType"));
		}
		return managerCommonServiceImpl.objectMetaList(vconnid, objectType, schema);
	}

	/** 객체 목록. 파라미터: vconnid, objectType, schema */
	@GetMapping("/objects")
	public ResponseResult<?> objectList(@RequestParam(value = "vconnid", required = true) String vconnid
			,@RequestParam(value = "objectType" ,required = true) String objectType
			,@RequestParam(value = "schema" ,required = true) String schema) throws Exception {
		if(objectType == null || com.varsql.core.db.servicemenu.DBObjectType.getDBObjectType(objectType) == null) { // unknown object type -> 422
			return com.varsql.web.util.VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid objectType : " + objectType, com.daracl.common.app.beans.api.ItemResponse.of("objectType"));
		}
		return managerCommonServiceImpl.objectList(vconnid, objectType, schema);
	}
}
