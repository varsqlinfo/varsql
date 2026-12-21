package com.varsql.web.app.plugin.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.plugin.service.PluginServiceImpl;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.util.SecurityUtil;

import lombok.RequiredArgsConstructor;

/**
 * SQL 작업 공간 플러그인(용어 사전 검색, 내 실행 이력 검색) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/plugins). conuid 는 경로 값(권한 검사 대상)을 쓴다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/plugins")
@RequiredArgsConstructor
public class PluginController {

	private final PluginServiceImpl pluginServiceImpl;

	/** 용어 사전 검색. 파라미터: searchValue, page, pageSize */
	@GetMapping("/glossary")
	public ResponseResult<?> glossarySearch(HttpServletRequest req) throws Exception {
		return pluginServiceImpl.glossarySearch(HttpUtils.getSearchParameter(req));
	}

	/** 내 sql 실행 이력 검색. 파라미터: searchValue, page, pageSize */
	@GetMapping("/history")
	public ResponseResult<?> historySearch(@PathVariable("conuid") String conuid, HttpServletRequest req) throws Exception {
		SearchParameter param = HttpUtils.getSearchParameter(req);
		// 서비스는 CONN_UUID 키에 vconnid 를 기대한다(기존과 같음)
		param.addCustomParam(HttpParamConstants.CONN_UUID, SecurityUtil.getVconnid(conuid));
		param.addCustomParam(HttpParamConstants.UID, SecurityUtil.userViewId());
		return pluginServiceImpl.historySearch(param);
	}
}
