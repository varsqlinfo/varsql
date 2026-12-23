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
import org.springframework.ui.ModelMap;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.ModelAndView;

import com.daracl.common.app.beans.ResponseResult;
import com.varsql.core.configuration.Configuration;
import com.varsql.web.app.setup.service.AppSetupService;
import com.varsql.web.app.setup.support.SetupDatabaseType;
import com.varsql.web.common.controller.AbstractController;
import com.varsql.web.constants.VIEW_PAGE;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 초기 설정. 설정 파일이 없을 때만 등록된다.
 *
 * 2026. 12. 19. varsql REST 전환.
 * <ul>
 * <li>GET /setup : 설정 화면(React 화면 검증 전까지 유지)</li>
 * <li>GET /api/setup : 설치 경로 / 설치 여부</li>
 * <li>GET /api/setup/install/progress : 설치 진행 상태(state, step, total, stage)</li>
 * <li>POST /api/setup/install : 설치(JSON body). 기존 설정 화면(setup.jsp)이 쓰는 /setup/install 도 React 설정 화면 검증 전까지 같이 둔다</li>
 * </ul>
 */
@Controller
@Conditional(AppSetupController.AppSetupControllerCondition.class)
@RequiredArgsConstructor
public class AppSetupController extends AbstractController {

	private final AppSetupService appSetupService;

	@GetMapping(value = {"/setup", "/setup/"})
	public ModelAndView setup(ModelAndView mav) throws Exception {
		ModelMap model = mav.getModelMap();
		model.addAllAttributes(setupInfoMap());
		return getModelAndView("/setup", VIEW_PAGE.SETUP, model);
	}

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

	@PostMapping(value = {"/api/setup/install", "/setup/install"}, consumes = MediaType.APPLICATION_JSON_VALUE)
	@ResponseBody
	public ResponseResult<?> install(@RequestBody @Valid SetupConfigDTO setupConfigDTO, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return appSetupService.install(setupConfigDTO);
	}

	private Map<String, Object> setupInfoMap() {
		Map<String, Object> info = new HashMap<>();
		info.put("installRoot", Configuration.getInstance().getInstallRoot());
		info.put("isInstall", Configuration.getInstance().existsAppConfigFile());
		// 고를 수 있는 내부 db 종류(드라이버가 클래스 경로에 있는지 포함)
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
