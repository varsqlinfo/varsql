package com.varsql.web.app.user.controller;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Map.Entry;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.web.app.database.service.DatabaseServiceImpl;
import com.varsql.web.app.user.service.UserMainServiceImpl;
import com.varsql.web.common.service.UserCommonService;

import lombok.RequiredArgsConstructor;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: UserMainController.java
* @DESC		: 사용자 메인(접속 DB 목록) REST API.
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2017. 11. 28. 			ytkim			최초작성
*2026. 12. 19.			varsql			REST 전환(/api/user). 메인 화면(JSP)은 React 로 대체

*-----------------------------------------------------------------------------
 */
@RestController
@RequestMapping("/api/user")
@RequiredArgsConstructor
public class UserMainController {

	private final UserMainServiceImpl userMainServiceImpl;

	private final DatabaseServiceImpl databaseServiceImpl;

	private final UserCommonService userCommonService;

	/**
	 * 접속 가능한 DB 목록. 호출할 때마다 권한 정보를 다시 읽는다(기존 메인 화면 / connectionInfo 와 동일).
	 * conuid 는 사용자별 DB 식별자로, 이후 /api/databases/{conuid} API 에 쓴다.
	 */
	@GetMapping("/connections")
	public ResponseResult<?> connections() {
		List<Map<String, Object>> databaseList = new ArrayList<>();
		for (Entry<String, DatabaseInfo> entry : userCommonService.reloadDatabaseList().entrySet()) {
			DatabaseInfo item = entry.getValue();

			Map<String, Object> addMap = new LinkedHashMap<>();
			addMap.put("conuid", entry.getKey());
			addMap.put("type", item.getType());
			addMap.put("name", item.getName());
			databaseList.add(addMap);
		}
		return ResponseResult.list(databaseList);
	}

	/**
	 * 열려 있던 DB 탭 정보(기존 메인 화면의 conTabInfo).
	 * 탭 정보는 로그인 사용자의 DB 목록(vconnid → conuid)으로 변환하므로 기존 메인 화면과 같이 목록을 먼저 다시 읽는다.
	 */
	@GetMapping("/connection-tabs")
	public ResponseResult<?> connectionTabs() {
		userCommonService.reloadDatabaseList();
		return ResponseResult.list(databaseServiceImpl.findTabInfo());
	}

	/** 사용자 검색(쪽지 수신자 등). 검색 파라미터: searchValue, page, pageSize */
	@GetMapping("/users")
	public ResponseResult<?> searchUserList(HttpServletRequest req) {
		return userMainServiceImpl.selectSearchUserList(HttpUtils.getSearchParameter(req));
	}
}
