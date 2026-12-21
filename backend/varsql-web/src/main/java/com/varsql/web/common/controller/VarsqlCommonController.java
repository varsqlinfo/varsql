package com.varsql.web.common.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.ModelAndView;

import com.varsql.web.constants.VIEW_PAGE;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.constants.ResultStatusCode;

/**
 *
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: VarsqlCommonController.java
* @DESC		: 공통 컨트롤러
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 2. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Controller
public class VarsqlCommonController extends AbstractController {

	private final Logger logger = LoggerFactory.getLogger(VarsqlCommonController.class);

	@RequestMapping(value={"","/"}, method= RequestMethod.GET)
	public ModelAndView welcome(HttpServletRequest req, HttpServletResponse res,
			ModelAndView mav) throws Exception {
		return getRedirectModelAndView("/login");
	}

	/**
	 *
	 * @Method Name  : invalidLogin
	 * @Method 설명 : 로그인 유효하지 않을때.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 2. 28.
	 * @변경이력  :
	 * @param req
	 * @param res
	 * @param mav
	 * @return
	 * @throws Exception
	 */
	@RequestMapping(value = "/invalidLogin")
	public @ResponseBody ResponseResult invalidLogin(HttpServletRequest req, HttpServletResponse res,
			ModelAndView mav) throws Exception {
		return ResponseResult.of(ResponseHeader.builder()
				.status(HttpServletResponse.SC_INTERNAL_SERVER_ERROR)
				.resultCode(ResultStatusCode.LOGIN_INVALID)
				.resultMessage("invalidLogin")
				.build(), null);
	}

	/**
	 *
	 * @Method Name  : helpPage
	 * @Method 설명 : 도움말
	 * @작성자   : ytkim
	 * @작성일   : 2018. 2. 28.
	 * @변경이력  :
	 * @param req
	 * @param res
	 * @param mav
	 * @return
	 * @throws Exception
	 */
	@RequestMapping(value = "/common/helpPage", method= RequestMethod.GET)
	public ModelAndView helpPage(HttpServletRequest req, HttpServletResponse res, ModelAndView mav) throws Exception {
		return getModelAndView("/help/mainHelp", VIEW_PAGE.COMMON);
	}

}