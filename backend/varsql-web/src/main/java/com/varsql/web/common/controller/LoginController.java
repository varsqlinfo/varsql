package com.varsql.web.common.controller;

import java.util.Collection;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.ModelMap;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.servlet.ModelAndView;

import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.web.common.service.UserCommonService;
import com.varsql.web.constants.VIEW_PAGE;

import lombok.RequiredArgsConstructor;



/**
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: LoginController.java
* @DESC		: 로그인  컨트롤러
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2019. 11. 1. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Controller
@RequiredArgsConstructor
public class LoginController extends AbstractController {

	private final Logger logger = LoggerFactory.getLogger(LoginController.class);
	
	private final UserCommonService userCommonService; 

	@RequestMapping(value = "/login", method = {RequestMethod.POST, RequestMethod.GET})
	public ModelAndView login(HttpServletRequest request, HttpServletResponse response) throws Exception {
		Authentication auth =  SecurityContextHolder.getContext().getAuthentication();

		if(auth != null && !"anonymousUser".equals(auth.getPrincipal())){
			final Collection<? extends GrantedAuthority> authorities = auth.getAuthorities();

			String url  = AuthorityTypeImpl.GUEST.mainPage();
			String tmpAuthority = "";
			for (final GrantedAuthority grantedAuthority : authorities) {
				tmpAuthority = grantedAuthority.getAuthority();
				if (tmpAuthority.equals(AuthorityTypeImpl.USER.name())) {
					url  =  AuthorityTypeImpl.USER.mainPage();
					break;
				}else if (tmpAuthority.equals(AuthorityTypeImpl.GUEST.name())) {
					url  =  AuthorityTypeImpl.GUEST.mainPage();
					break;
				}else if (tmpAuthority.equals(AuthorityTypeImpl.MANAGER.name())) {
					url  =  AuthorityTypeImpl.USER.mainPage();
					break;
				}else if (tmpAuthority.equals(AuthorityTypeImpl.ADMIN.name())) {
					url  =  AuthorityTypeImpl.USER.mainPage();
					break;
				}
			}

			return getRedirectModelAndView(url);
		}

		return getModelAndView("/loginForm", VIEW_PAGE.LOGIN);
	}

	@RequestMapping(value="/login", params="mode" , method = RequestMethod.GET)
	public ModelAndView loginFailed(HttpServletRequest request, HttpServletResponse response , ModelAndView mav) throws Exception {
		ModelMap model = mav.getModelMap();
		model.addAttribute("login", "fail");

		return  getModelAndView("/loginForm", VIEW_PAGE.LOGIN , model);
	}

	/**
	 *
	 * @Method Name  : accessDenied
	 * @Method 설명 : 권한없음
	 * @작성자   : ytkim
	 * @작성일   : 2019. 11. 1.
	 * @변경이력  :
	 * @return
	 * @throws Exception
	 */
	@RequestMapping(value = "/accessDenied", method = RequestMethod.GET)
	public ModelAndView accessDenied() throws Exception {
		return getRedirectModelAndView("/login");
	}
	
	@RequestMapping(value = "/lostPassword", method = RequestMethod.GET)
	public ModelAndView lostPassword(HttpServletRequest request, HttpServletResponse response , ModelAndView mav) throws Exception {
		return getModelAndView("/lostPassword", VIEW_PAGE.LOGIN);
	}
		
	/**
	 * @Method Name  : resetPassword
	 * @desc : reset password 
	 * @param request
	 * @param response
	 * @param mav
	 * @return
	 * @throws Exception
	 */
	@RequestMapping(value = "/resetPassword", method = RequestMethod.GET)
	public ModelAndView resetPassword(@RequestParam(value = "token", required = true) String token, ModelAndView mav, HttpServletRequest req) throws Exception {
		
		if(userCommonService.isValidToken(token)) {
			ModelMap model = mav.getModelMap();
			return getModelAndView("/resetPassword", VIEW_PAGE.LOGIN, model);
		}else {
			return getModelAndView("/resetPasswordFail", VIEW_PAGE.LOGIN);
		}
	}
		
}
