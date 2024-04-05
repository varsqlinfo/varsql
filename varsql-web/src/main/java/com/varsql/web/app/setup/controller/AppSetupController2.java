package com.varsql.web.app.setup.controller;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Conditional;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ResponseBody;

import com.varsql.web.common.controller.AbstractController;
import com.varsql.web.configuration.InitCondition;



/**
 * app setup controller
 * 
 * @author ytkim
 *
 */
@Controller
public class AppSetupController2 extends AbstractController {

	private final Logger logger = LoggerFactory.getLogger(AppSetupController2.class);
	

	@GetMapping(value = {"/asdf"})
	public @ResponseBody Object login(HttpServletRequest request, HttpServletResponse response) throws Exception {
		System.out.println("@22222222222");
		return "asdfasfd";
	}

	
}
