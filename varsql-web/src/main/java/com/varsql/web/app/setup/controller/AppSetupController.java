package com.varsql.web.app.setup.controller;

import java.util.Set;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.validation.ConstraintViolation;
import javax.validation.ConstraintViolationException;
import javax.validation.Valid;
import javax.validation.Validation;
import javax.validation.Validator;
import javax.validation.ValidatorFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Conditional;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Controller;
import org.springframework.validation.BindingResult;
import org.springframework.validation.ObjectError;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.ModelAndView;

import com.varsql.web.app.setup.service.AppSetupService;
import com.varsql.web.common.controller.AbstractController;
import com.varsql.web.configuration.InitCondition;
import com.varsql.web.constants.VIEW_PAGE;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ResponseResult;



/**
 * app setup controller
 * 
 * @author ytkim
 *
 */
@Controller
@RequestMapping("/setup")
public class AppSetupController extends AbstractController {

	private final Logger logger = LoggerFactory.getLogger(AppSetupController.class);
	
	@Autowired
	private AppSetupService appSetupService;

	@GetMapping(value = {"","/"})
	public ModelAndView login(HttpServletRequest request, HttpServletResponse response) throws Exception {
		return getModelAndView("/setup", VIEW_PAGE.SETUP);
	}

	@PostMapping(value = "/install", consumes = MediaType.APPLICATION_JSON_VALUE)
	@ResponseBody
	public ResponseResult install(@RequestBody @Valid SetupConfigDTO setupConfigDTO, BindingResult result,HttpServletRequest req, HttpServletResponse res) throws Exception {
		
		System.out.println("111111111111");
//	public ResponseResult install(HttpServletRequest req, HttpServletResponse res) throws Exception {
		if(result.hasErrors()){
			for(ObjectError errorVal :result.getAllErrors()){
				logger.warn("###  install validation {}",errorVal.toString());
			}
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		
		ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
	    Validator validator = factory.getValidator();
	    Set<ConstraintViolation<AdminVO>> violations = validator.validate(setupConfigDTO.getUserInfo());
	    if (!violations.isEmpty()) {
	    	
	    }
		
		return appSetupService.install(setupConfigDTO);
	}
	
		
	
}
