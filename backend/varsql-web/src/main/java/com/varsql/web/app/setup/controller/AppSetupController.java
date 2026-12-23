package com.varsql.web.app.setup.controller;

import java.util.HashMap;
import java.util.Map;

import jakarta.validation.Valid;

import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseBody;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.core.configuration.Configuration;
import com.varsql.web.app.setup.service.AppSetupService;
import com.varsql.web.app.setup.support.SetupDatabaseType;
import com.varsql.web.common.controller.AbstractController;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 초기 설정. 설정 파일이 없을 때만 등록된다.
 *
 * 2026. 12. 19. varsql REST 전환.
 * <ul>
 * <li>GET /api/setup : 설치 경로 / 설치 여부</li>
 * <li>GET /api/setup/install/progress : 설치 진행 상태(state, step, total, stage)</li>
 * <li>POST /api/setup/install : 설치(JSON body)</li>
 * <li>POST /api/setup/driver : 내부 db 의 JDBC 드라이버 jar 올리기(multipart: type, file)</li>
 * </ul>
 * 설정 화면은 React({컨텍스트}/app/setup)다. 2026. 12. 23. JSP 설정 화면(GET /setup, POST /setup/install)을 없앴다.
 */
@Controller
@Conditional(AppSetupController.AppSetupControllerCondition.class)
@RequiredArgsConstructor
public class AppSetupController extends AbstractController {

	private final AppSetupService appSetupService;

	@GetMapping("/api/setup")
	@ResponseBody
	public ResponseResult<?> setupInfo() throws Exception {
		return ResponseResult.item(setupInfoMap());
	}

	@GetMapping("/api/setup/install/progress")
	@ResponseBody
	public ResponseResult<?> installProgress() {
		return ResponseResult.item(appSetupService.progress());
	}

	@PostMapping(value = "/api/setup/install", consumes = MediaType.APPLICATION_JSON_VALUE)
	@ResponseBody
	public ResponseResult<?> install(@RequestBody @Valid SetupConfigDTO setupConfigDTO, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return appSetupService.install(setupConfigDTO);
	}

	/** 내부 db 의 JDBC 드라이버 jar 올리기. 고른 db 의 드라이버가 들어 있는 jar 만 받는다 */
	@PostMapping(value = "/api/setup/driver", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseBody
	public ResponseResult<?> uploadDriver(@org.springframework.web.bind.annotation.RequestParam("type") String type
			, @org.springframework.web.bind.annotation.RequestParam("file") java.util.List<org.springframework.web.multipart.MultipartFile> files) {
		return appSetupService.uploadDriver(type, files);
	}

	private Map<String, Object> setupInfoMap() {
		Map<String, Object> info = new HashMap<>();
		info.put("installRoot", Configuration.getInstance().getInstallRoot());
		info.put("isInstall", Configuration.getInstance().existsAppConfigFile());
		// 고를 수 있는 내부 db 종류(드라이버가 있는지 포함: 클래스 경로 또는 올린 jar)
		info.put("dbTypes", SetupDatabaseType.toList());
		return info;
	}

	public static class AppSetupControllerCondition implements Condition {
    	@Override
    	public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
    		return !Configuration.getInstance().existsAppConfigFile();
    	}
    }
}
