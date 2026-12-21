package com.varsql.web.common.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.constants.HttpSessionConstants;
import com.varsql.web.util.VarsqlUtils;

/**
 * 오래 걸리는 작업(내보내기 등)의 진행 정보 REST API. 진행 정보는 요청한 세션에 있다.
 *
 * 2026. 12. 19. varsql REST 전환(/api/progress/{progressUid}).
 */
@RestController
@RequestMapping("/api/progress")
public class ProgressInfoController {

	/** 진행 정보. 파라미터: type(remove 면 조회 후 지움). 완료 / 실패면 조회 후 지운다(기존과 같음) */
	@GetMapping("/{progressUid}")
	public ResponseResult<?> progress(@PathVariable("progressUid") String progressUid,
			@RequestParam(value = "type", required = false, defaultValue = "") String type, HttpServletRequest req) throws Exception {

		String sessAttrKey = HttpSessionConstants.progressKey(progressUid);
		Object obj = req.getSession().getAttribute(sessAttrKey);

		if ("complete".equals(obj) || "fail".equals(obj) || "remove".equals(type)) {
			req.getSession(true).removeAttribute(sessAttrKey);
		}

		return VarsqlUtils.getResponseResultItemOne(obj);
	}
}
