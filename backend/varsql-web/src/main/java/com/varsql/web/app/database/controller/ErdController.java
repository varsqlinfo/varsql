package com.varsql.web.app.database.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.app.database.service.ErdServiceImpl;
import com.varsql.web.util.SecurityUtil;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;

/**
 * ERD 저장 / 이력 REST API (/api/databases/{conuid}/erd).
 * 접속 db 하나에 ERD 하나(VTERD)이고, 저장할 때마다 바뀌기 전 값이 VTERD_HISTORY 에 남는다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/erd")
@RequiredArgsConstructor
public class ErdController {

	private final ErdServiceImpl erdServiceImpl;

	/** 저장한 ERD. body.item: erdVal(json 문자열), version, regId, regName, regDt, updId, updName, updDt. 저장한 적이 없으면 item 없음 */
	@GetMapping
	public ResponseResult<?> erd(@PathVariable("conuid") String conuid) {
		return erdServiceImpl.findErd(SecurityUtil.getVconnid(conuid));
	}

	/**
	 * ERD 저장. 파라미터: erdVal(json), version(읽어 간 버전, 처음이면 0).
	 * body.item: version(새 버전). 그 사이 다른 사람이 저장했으면 409(body.item.version = 지금 버전)
	 */
	@PostMapping
	public ResponseResult<?> save(@PathVariable("conuid") String conuid
			, @RequestParam(value = "erdVal", required = true) String erdVal
			, @RequestParam(value = "version", defaultValue = "0") long version) {
		return erdServiceImpl.saveErd(SecurityUtil.getVconnid(conuid), erdVal, version);
	}

	/** 이력 목록(최근 버전부터). body.list: histSeq, version, updId, updName, updDt, regId, regName, regDt */
	@GetMapping("/histories")
	public ResponseResult<?> histories(@PathVariable("conuid") String conuid, HttpServletRequest req) {
		return erdServiceImpl.findHistories(SecurityUtil.getVconnid(conuid), com.daracl.common.utils.HttpUtils.getSearchParameter(req));
	}

	/** 이력 하나. body.item: 이력 목록의 값 + erdVal */
	@GetMapping("/histories/{histSeq}")
	public ResponseResult<?> history(@PathVariable("conuid") String conuid, @PathVariable("histSeq") long histSeq) {
		return erdServiceImpl.findHistory(SecurityUtil.getVconnid(conuid), histSeq);
	}
}
