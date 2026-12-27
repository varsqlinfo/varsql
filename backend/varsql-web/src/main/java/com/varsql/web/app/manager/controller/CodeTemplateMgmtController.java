package com.varsql.web.app.manager.controller;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.core.common.template.UserTemplateFactory;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.app.codetemplate.CodeTemplateJson;
import com.varsql.web.app.codetemplate.CodeTemplateService;
import com.varsql.web.app.manager.service.ManagerDbAccessService;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 코드 생성 템플릿(객체 메뉴의 사용자 템플릿) 관리 : 공통(SYSTEM)과 접속별(DB).
 * 개인 템플릿은 SQL 화면의 설정에서 사용자가 직접 고친다(/api/databases/{conuid}/preferences/code-templates/user).
 */
@RestController
@RequestMapping("/api/manager/code-templates")
@RequiredArgsConstructor
public class CodeTemplateMgmtController {

	private final CodeTemplateService codeTemplateService;

	private final ManagerDbAccessService managerDbAccessService;

	/**
	 * 범위의 템플릿. 파라미터 : scope(SYSTEM / DB), vconnid(DB 일 때).
	 * body.item : value(json 배열), usingDefault(공통을 저장한 적이 없어 기본 템플릿을 보여 주는지)
	 */
	@GetMapping
	public ResponseResult<?> templates(@RequestParam("scope") String scope, @RequestParam(value = "vconnid", required = false) String vconnid) {
		Map<String, Object> item = new LinkedHashMap<>();
		if (CodeTemplateService.SCOPE_SYSTEM.equals(scope)) {
			item.put("value", CodeTemplateJson.write(codeTemplateService.systemGroups()));
			item.put("usingDefault", !codeTemplateService.hasSystemGroups());
		} else if (CodeTemplateService.SCOPE_DB.equals(scope) && vconnid != null && !vconnid.isBlank()) {
			managerDbAccessService.checkVconnids(List.of(vconnid), "code template");
			item.put("value", CodeTemplateJson.write(codeTemplateService.dbGroups(vconnid.trim())));
			item.put("usingDefault", false);
		} else {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid scope : " + scope);
		}
		return VarsqlUtils.getResponseResultItemOne(item);
	}

	/** 범위의 템플릿 저장. 파라미터 : scope, vconnid(DB 일 때), prefVal(json 배열). 공통을 빈 목록으로 저장하면 기본 템플릿으로 돌아간다 */
	@PutMapping
	public ResponseResult<?> save(@RequestParam("scope") String scope, @RequestParam(value = "vconnid", required = false) String vconnid
			, @RequestParam(value = "prefVal", required = false) String prefVal) {
		try {
			if (CodeTemplateService.SCOPE_SYSTEM.equals(scope)) {
				codeTemplateService.saveSystem(prefVal);
			} else if (CodeTemplateService.SCOPE_DB.equals(scope) && vconnid != null && !vconnid.isBlank()) {
				managerDbAccessService.checkVconnids(List.of(vconnid), "code template");
				codeTemplateService.saveDb(vconnid.trim(), prefVal);
			} else {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid scope : " + scope);
			}
		} catch (CodeTemplateJson.InvalidValueException e) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, e.getMessage());
		}
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 * 템플릿(JEXL) 실행 : 편집 화면의 결과 확인. SQL 화면의 /api/databases/{conuid}/utils/template-render 와 같다(접속 없이 쓴다).
	 * body(JSON) : template, data, trim
	 */
	@PostMapping("/render")
	public ResponseResult<?> render(@RequestBody Map<String, Object> body) {
		Object template = body.get("template");
		Object data = body.get("data");
		@SuppressWarnings("unchecked")
		Map<String, Object> vars = data instanceof Map<?, ?> ? (Map<String, Object>) data : Map.of();
		try {
			String result = UserTemplateFactory.getInstance().render(template == null ? "" : String.valueOf(template), vars);
			return ResponseResult.item(Boolean.TRUE.equals(body.get("trim")) ? result.strip() : result);
		} catch (VarsqlRuntimeException e) {
			// 사용자가 쓴 템플릿 오류라 오류 로그(DB)에 남기지 않고 메시지만 돌려준다
			return ResponseResult.of(ResponseHeader.builder().resultCode(e.getErrorCode()).messageCode(e.getMessageKey())
					.resultMessage(ServerMessages.getOrDefault(e.getMessageKey(), e.getErrorMessage(), e.getMessageArgs())).build(), null);
		}
	}
}
