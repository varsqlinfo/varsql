package com.varsql.web.app.admin.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.admin.service.AdminDbMgmtServiceImpl;
import com.varsql.web.app.admin.service.EnvironmentViewServiceImpl;

import lombok.RequiredArgsConstructor;

/**
 * 관리자 화면 공통 정보 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/admin). 기존 화면 모델에 넣던 값을 조회 API 로 둔다.
 * 데이터 없이 화면만 그리던 메뉴(관리자 / DB 관리자 / 오류 로그 / 리포트 화면)는 React 화면으로 대체한다.
 */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

	private final AdminDbMgmtServiceImpl adminDbMgmtServiceImpl;

	private final EnvironmentViewServiceImpl environmentViewServiceImpl;

	/** DB 유형별 jdbc url 형식(기존 DB 관리 화면의 jdbcUrlFormat) */
	@GetMapping("/jdbc-url-formats")
	public ResponseResult<?> jdbcUrlFormats() throws Exception {
		return ResponseResult.item(adminDbMgmtServiceImpl.dbTypeUrlFormat());
	}

	/** DB 유형 목록(기존 드라이버 / 사용자 메뉴 관리 화면의 dbtype) */
	@GetMapping("/db-types")
	public ResponseResult<?> dbTypes() throws Exception {
		return ResponseResult.item(adminDbMgmtServiceImpl.selectAllDbType());
	}

	/** 애플리케이션 설정 정보 */
	@GetMapping("/env/app-config")
	public ResponseResult<?> appEnv() throws Exception {
		return ResponseResult.item(environmentViewServiceImpl.appConfigInfo());
	}

	/** 시스템 정보 */
	@GetMapping("/env/system-info")
	public ResponseResult<?> systemInfo() throws Exception {
		return ResponseResult.item(environmentViewServiceImpl.systemInfo());
	}
}
