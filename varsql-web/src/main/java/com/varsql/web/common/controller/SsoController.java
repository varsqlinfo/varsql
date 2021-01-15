package com.varsql.web.common.controller;

import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.servlet.ModelAndView;

import com.varsql.core.auth.AuthorityType;
import com.varsql.core.configuration.VarsqlWebConfig;
import com.varsql.core.exception.ConfigurationLoadException;
import com.varsql.core.sso.SsoBeanFactory;
import com.varsql.core.sso.SsoHandler;
import com.varsql.web.security.SsoAuthToken;
import com.varsql.web.security.UserService;
import com.varsql.web.security.VarsqlAuthenticationProvider;

/**
*
*
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: SsoLoginController.java
* @DESC		: sso 컨트롤러
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
 DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 2. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
*/
@Controller
@RequestMapping("/sso")
public class SsoController implements InitializingBean  {
	
	/** The Constant logger. */
	private final static Logger logger = LoggerFactory.getLogger(SsoController.class);
	
	@Autowired
    private SsoBeanFactory ssoBeanFactory;
	
	@Autowired
	private VarsqlAuthenticationProvider varsqlAuthenticationProvider; 
	
	private SsoHandler ssoHandler;
	
	@RequestMapping(value="/proc" )
	public ModelAndView proc(HttpServletRequest request,HttpServletResponse response, ModelAndView mav)  {
		if(!ssoHandler.beforeSsoHandler(request, response)) {
			return new ModelAndView("redirect:/");
		}
		logger.debug("SsoController req uri : {} " , request.getRequestURI());
    	
    	String usrid = ssoHandler.handler(request, response);
    	
    	if(!StringUtils.isBlank(usrid)) {
    		SecurityContextHolder.getContext().setAuthentication(varsqlAuthenticationProvider.authenticate(new SsoAuthToken(usrid)));
    	}
    	
		return new ModelAndView("redirect:" + AuthorityType.USER.getMainPage());
	}
		
    
    @Override
    public void afterPropertiesSet() throws ServletException {
    	this.ssoHandler = ssoBeanFactory.getSsoBean();
    	
    	if(this.ssoHandler == null) {
    		throw new ConfigurationLoadException(String.format("custom sso component '%s' null ", VarsqlWebConfig.getInstance().getSsoConfig().getComponentName()));
    	}
    }
}
