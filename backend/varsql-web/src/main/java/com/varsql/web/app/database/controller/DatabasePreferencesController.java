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

		if(key == PREFKEY.CONTEXTMENU_SERVICEOBJECT || key == PREFKEY.CONVERT_TEXT) {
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
		return preferencesServiceImpl.savePreferencesInfo(preferencesInfo);
	}

	/** 정의된 설정 키만 허용한다(임의 키로 저장 / 조회하지 않도록) */
	private PREFKEY findPrefKey(String prefKey) {
		return Arrays.stream(PreferencesConstants.PREFKEY.values()).filter(item -> item.key().equals(prefKey)).findFirst().orElse(null);
	}
}
