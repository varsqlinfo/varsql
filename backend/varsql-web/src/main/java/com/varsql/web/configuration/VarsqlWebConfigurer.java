package com.varsql.web.configuration;

import jakarta.servlet.ServletContextListener;

import org.springframework.boot.web.server.ErrorPageRegistrar;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.boot.web.servlet.ServletListenerRegistrationBean;
import org.springframework.boot.web.servlet.server.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.web.filter.CharacterEncodingFilter;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.configuration.VarsqlWebConfig;
import com.varsql.core.configuration.beans.web.CorsBean;


/**
 * -----------------------------------------------------------------------------
* @fileName		: VarsqlWebConfigurer.java
* @desc		:
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 9. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */

public class VarsqlWebConfigurer implements WebMvcConfigurer {
	
	@Bean
	public WebServerFactoryCustomizer<ConfigurableServletWebServerFactory> webServerFactoryCustomizer() {
		return factory -> {
			factory.setContextPath(Configuration.getInstance().getContextPath());
			setEmptyDocumentRoot(factory);
		};
	}

	/**
	 * 내장 Tomcat 의 문서 루트를 빈 폴더로 둔다.
	 * java -jar 로 war 를 띄우면 Spring Boot 는 war 파일 자체를 문서 루트로 쓰고, Tomcat 은 war 안의 WEB-INF/lib jar 마다
	 * 자원 묶음(JarWarResourceSet)을 만든다. 이 상태에서 상위 클래스 로더에 없는 이름(mybatis 매퍼 namespace, ResourceBundle 후보 등)을 찾으면
	 * jar 를 하나씩 처음부터 끝까지 읽어, DB 를 처음 열 때 10초 가까이 걸렸다(2026-12-24 측정).
	 * war 루트에서 직접 제공하는 파일은 없다(화면은 classpath 의 static/app, 클래스는 상위 클래스 로더가 읽는다).
	 */
	private static void setEmptyDocumentRoot(ConfigurableServletWebServerFactory factory) {
		try {
			java.io.File documentRoot = java.nio.file.Files.createTempDirectory("varsql-docbase").toFile();
			documentRoot.deleteOnExit();
			factory.setDocumentRoot(documentRoot);
		} catch (java.io.IOException e) {
			// 만들지 못하면 기본 문서 루트를 그대로 쓴다(느릴 뿐 동작은 같다)
			org.slf4j.LoggerFactory.getLogger(VarsqlWebConfigurer.class).warn("document root temp directory create fail : {}", e.getMessage());
		}
	}

	@Bean
	public ServletListenerRegistrationBean<ServletContextListener> listenerRegistrationBean() {
		ServletListenerRegistrationBean<ServletContextListener> bean = new ServletListenerRegistrationBean<>();
		bean.setListener(new ContextLoaderListener());
		return bean;
	}

	@Bean
	public ErrorPageRegistrar errorPageRegistrar(){
	    return new VarsqlErrorPageRegistrar();
	}

	@Bean
	public FilterRegistrationBean<CharacterEncodingFilter> filterRegistrationBean() {
	    FilterRegistrationBean<CharacterEncodingFilter> registrationBean = new FilterRegistrationBean<>();
	    CharacterEncodingFilter characterEncodingFilter = new CharacterEncodingFilter();
	    characterEncodingFilter.setForceEncoding(true);
	    characterEncodingFilter.setEncoding(VarsqlConstants.CHAR_SET);
	    registrationBean.setFilter(characterEncodingFilter);
	    registrationBean.setOrder(Integer.MIN_VALUE);
	    registrationBean.addUrlPatterns("/*");
	    return registrationBean;
	}
}
