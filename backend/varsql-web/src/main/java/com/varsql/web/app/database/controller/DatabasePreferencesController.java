package com.varsql.web.app.database.controller;

import java.util.Arrays;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.core.configuration.PreferencesDataFactory;
import com.varsql.web.app.database.service.PreferencesServiceImpl;
import com.varsql.web.constants.PreferencesConstants;
import com.varsql.web.constants.PreferencesConstants.PREFKEY;
import com.varsql.web.dto.user.PreferencesRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import com.varsql.web.app.codetemplate.CodeTemplateJson;
import com.varsql.web.app.codetemplate.CodeTemplateService;
import com.varsql.web.util.SecurityUtil;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;

/**
 * DB 별 사용자 환경설정 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/preferences).
 * 설정 화면(일반, 단축키, 포맷, 에디터, 내보내기 등)은 데이터 없이 화면만 그리던 JSP 였으므로 React 화면으로 대체하고,
 * 설정 값 조회 / 저장만 API 로 둔다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/preferences")
@RequiredArgsConstructor
public class DatabasePreferencesController {

	private final PreferencesServiceImpl preferencesServiceImpl;

	private final CodeTemplateService codeTemplateService;

	/**
	 * 설정 값 조회. prefKey 는 PreferencesConstants.PREFKEY 의 key(예: main.contextmenu.serviceobject).
	 * 저장 값이 없을 때: 컨텍스트 메뉴 / 텍스트 변환은 기본값, 그 밖의 설정은 "{}" (기존 화면과 같음).
	 * body.item: 설정 값(JSON 문자열)
	 */
	@GetMapping("/{prefKey:.+}")
	public ResponseResult<?> preferences(@PathVariable("prefKey") String prefKey, PreferencesRequestDTO preferencesInfo) throws Exception {
		PREFKEY key = findPrefKey(prefKey);
		if(key == null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid preferences key : " + prefKey);
		}

		preferencesInfo.setPrefKey(key.key());

		// 코드 생성 템플릿 : 공통 → DB → 개인 순으로 합친 값(객체 메뉴가 읽는다)
		if(key == PREFKEY.CONTEXTMENU_SERVICEOBJECT) {
			return VarsqlUtils.getResponseResultItemOne(codeTemplateService.effectiveValue(preferencesInfo.getVconnid(), SecurityUtil.userViewId()));
		}

		if(key == PREFKEY.CONVERT_TEXT) {
			String prefVal = preferencesServiceImpl.selectPreferencesInfo(preferencesInfo);
			return VarsqlUtils.getResponseResultItemOne(prefVal == null ? PreferencesDataFactory.getInstance().getDefaultValue(key.key()) : prefVal);
		}

		return VarsqlUtils.getResponseResultItemOne(preferencesServiceImpl.selectPreferencesInfo(preferencesInfo, true));
	}

	/** 설정 값 저장. 파라미터: prefVal (기존 /database/preferences/save) */
	@PutMapping("/{prefKey:.+}")
	public ResponseResult<?> save(@PathVariable("prefKey") String prefKey, PreferencesRequestDTO preferencesInfo) throws Exception {
		PREFKEY key = findPrefKey(prefKey);
		if(key == null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid preferences key : " + prefKey);
		}

		preferencesInfo.setPrefKey(key.key());

		// 코드 생성 템플릿은 개인 범위로 저장한다(빈 값이면 개인 템플릿을 모두 지운다). 표시 값은 서비스만 쓴다
		if(key == PREFKEY.CONTEXTMENU_SERVICEOBJECT) {
			return saveUserTemplates(preferencesInfo);
		}
		if(key == PREFKEY.CONTEXTMENU_MIGRATED) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "read only preferences key : " + prefKey);
		}
		return preferencesServiceImpl.savePreferencesInfo(preferencesInfo);
	}

	private ResponseResult<?> saveUserTemplates(PreferencesRequestDTO preferencesInfo) {
		try {
			codeTemplateService.saveUser(preferencesInfo.getVconnid(), SecurityUtil.userViewId(), preferencesInfo.getPrefVal());
		} catch (CodeTemplateJson.InvalidValueException e) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, e.getMessage());
		}
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 * 개인 코드 생성 템플릿 편집 화면 값.
	 * body.item : value(개인 템플릿 json 배열), inherited(물려받는 메뉴 : scope SYSTEM / DB, name, templateCount)
	 */
	@GetMapping("/code-templates/user")
	public ResponseResult<?> userTemplates(PreferencesRequestDTO preferencesInfo) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("value", CodeTemplateJson.write(codeTemplateService.userGroups(preferencesInfo.getVconnid(), SecurityUtil.userViewId())));
		item.put("inherited", codeTemplateService.inheritedGroups(preferencesInfo.getVconnid()));
		return VarsqlUtils.getResponseResultItemOne(item);
	}

	/** 개인 코드 생성 템플릿 저장. 파라미터 : prefVal(json 배열, 빈 값이면 개인 템플릿을 모두 지운다) */
	@PutMapping("/code-templates/user")
	public ResponseResult<?> saveUserTemplatesValue(PreferencesRequestDTO preferencesInfo) {
		return saveUserTemplates(preferencesInfo);
	}

	/** 정의된 설정 키만 허용한다(임의 키로 저장 / 조회하지 않도록) */
	private PREFKEY findPrefKey(String prefKey) {
		return Arrays.stream(PreferencesConstants.PREFKEY.values()).filter(item -> item.key().equals(prefKey)).findFirst().orElse(null);
	}
}
