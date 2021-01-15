package com.varsql.core.sso;

import org.springframework.beans.factory.BeanFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.varsql.core.configuration.VarsqlWebConfig;


@Component
public class SsoBeanFactory {
    private final BeanFactory beanFactory;

    @Autowired
    public SsoBeanFactory(BeanFactory beanFactory) {
        this.beanFactory = beanFactory;
    }
    
    public SsoHandler getSsoBean() {
    	 return beanFactory.getBean(VarsqlWebConfig.getInstance().getSsoConfig().getComponentName(), SsoHandler.class);
    }
}