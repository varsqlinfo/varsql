package com.varsql.web.common.filter;

import java.io.IOException;

import javax.servlet.FilterChain;
import javax.servlet.ServletException;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import com.varsql.core.configuration.VarsqlWebConfig;
import com.varsql.core.exception.ConfigurationLoadException;
import com.varsql.core.sso.SsoBeanFactory;
import com.varsql.core.sso.SsoHandler;
import com.varsql.web.security.SsoAuthToken;
import com.varsql.web.security.VarsqlAuthenticationProvider;
import com.vartech.common.utils.StringUtils;

public class VarsqlSsoFilter extends OncePerRequestFilter {
	
	private static final Logger logger = LoggerFactory.getLogger(VarsqlSsoFilter.class);

	@Autowired
    private SsoBeanFactory ssoBeanFactory;
	
	@Autowired
	private VarsqlAuthenticationProvider varsqlAuthenticationProvider; 
	
	private SsoHandler ssoHandler;
		
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {
    	
    	logger.debug("VarsqlSsoFilter req uri : {} " , request.getRequestURI());
    	
    	String usrid = ssoHandler.handler(request, response);
    	
    	if(!StringUtils.isBlank(usrid)) {
    		SecurityContextHolder.getContext().setAuthentication(varsqlAuthenticationProvider.authenticate(new SsoAuthToken(usrid)));
    	}
    	
        filterChain.doFilter(request,response);
    }
    
    @Override
    public void afterPropertiesSet() throws ServletException {
    	this.ssoHandler = ssoBeanFactory.getSsoBean();
    	
    	if(this.ssoHandler == null) {
    		throw new ConfigurationLoadException(String.format("custom sso component '%s' null ", VarsqlWebConfig.getInstance().getSsoConfig().getComponentName()));
    	}
    	super.afterPropertiesSet();
    }
}