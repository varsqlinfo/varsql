package com.varsql.web.configuration;

import java.io.File;
import java.io.IOException;
import java.util.concurrent.TimeUnit;

import jakarta.annotation.PostConstruct;
import jakarta.servlet.MultipartConfigElement;
import jakarta.servlet.ServletContext;
import jakarta.servlet.ServletException;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.error.ErrorMvcAutoConfiguration;
import org.springframework.boot.web.servlet.MultipartConfigFactory;
import org.springframework.boot.web.servlet.ServletContextInitializer;
import org.springframework.util.unit.DataSize;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.context.annotation.Import;
import org.springframework.context.support.MessageSourceAccessor;
import org.springframework.context.support.ReloadableResourceBundleMessageSource;
import org.springframework.format.FormatterRegistry;
import org.springframework.stereotype.Component;
import org.springframework.stereotype.Controller;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartResolver;
import org.springframework.web.multipart.support.StandardServletMultipartResolver;
import org.springframework.web.multipart.support.MultipartFilter;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.config.annotation.DefaultServletHandlerConfigurer;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.resource.PathResourceResolver;
import com.varsql.web.common.i18n.VarsqlLocaleResolver;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.common.interceptor.DatabaseAuthInterceptor;
import com.varsql.web.common.interceptor.DatabaseBoardAuthInterceptor;
import com.varsql.web.common.interceptor.LanguageInterceptor;
import com.varsql.web.common.interceptor.ManagerDbAuthInterceptor;
import com.varsql.web.app.manager.service.ManagerDbAccessService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.constants.SecurityConstants;
import com.varsql.web.util.VarsqlUtils;

/**
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: VarsqlWebMvcConfig.java
* @DESC		: web 설정.
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2017. 3. 15.			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Configuration
@ComponentScan(
	basePackages = { "com.varsql.web"},
	includeFilters = {
		@ComponentScan.Filter(type = FilterType.ANNOTATION, value = { Controller.class, Service.class, Component.class}),
	}
	,excludeFilters = {
			@ComponentScan.Filter(type = FilterType.REGEX, pattern = "(configuration)\\.*")	
	}
)
@Import(value = {
       VarsqlMainConfigurer.class
})
@EnableAutoConfiguration(exclude = ErrorMvcAutoConfiguration.class)  // "/error" request mapping 를 spring 기본을 사용하지 않기 위해 설정.
public class VarsqlWebMvcConfigurer extends VarsqlWebConfigurer {

	@Autowired
	private ObjectProvider<ManagerDbAccessService> managerDbAccessServiceProvider;

    private static final int CACHE_PERIOD = 31556926; // one year

    @PostConstruct
    public void init() {
    }

    /**
     * @method  : reloadableResourceBundleMessageSource
     * @desc : 매시지 처리
     * @author   : ytkim
     * @date   : 2020. 4. 21.
     * @return
     */
    @Bean(name = ResourceConfigConstants.APP_MESSAGE_SOURCE)
    public ReloadableResourceBundleMessageSource reloadableResourceBundleMessageSource() {
    	AppResourceMessageBundleSource messageSource = new AppResourceMessageBundleSource();
        messageSource.setBasenames("classpath:nl/messages", "classpath:nl/label/label", "classpath:nl/menu/menu" );
        messageSource.setDefaultEncoding(VarsqlConstants.CHAR_SET);

        if(VarsqlUtils.isRuntimeLocal()) {
        	messageSource.setCacheSeconds(3);
        }
        messageSource.setFallbackToSystemLocale(false);
        
        // message 없을때 에러 코드 표시 여부.
        //messageSource.setUseCodeAsDefaultMessage(true);
        return messageSource;
    }


	@Bean
    public MessageSourceAccessor messageSourceAccessor() {
        return new MessageSourceAccessor(reloadableResourceBundleMessageSource());
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        // React 화면(frontend/dist → war 의 classpath:/static/app/). 파일 이름에 hash 가 붙는 assets 는 오래 캐시한다
        registry
            .addResourceHandler("/app/assets/**")
                .addResourceLocations(SPA_LOCATION + "assets/")
                .setCacheControl(CacheControl.maxAge(365, TimeUnit.DAYS).cachePublic());

        // 그 밖의 /app/** 는 파일이 없으면 index.html(SPA fallback). index.html 은 배포마다 바뀌므로 캐시하지 않는다
        registry
            .addResourceHandler("/app", "/app/", "/app/**")
                .addResourceLocations(SPA_LOCATION)
                .setCacheControl(CacheControl.noCache())
                .resourceChain(false)
                .addResolver(new SpaFallbackResourceResolver());
    }

    /** React 화면 위치 */
    public static final String SPA_LOCATION = "classpath:/static/app/";

    /**
     * 요청한 파일이 없으면 index.html 을 준다(react-router 경로 새로고침 / 직접 접근).
     * 확장자가 있는 요청(없는 js, css 등)은 404 로 둔다.
     */
    static class SpaFallbackResourceResolver extends PathResourceResolver {
        @Override
        protected Resource getResource(String resourcePath, Resource location) throws IOException {
            if (!resourcePath.isEmpty()) {
                Resource requested = location.createRelative(resourcePath);
                if (requested.exists() && requested.isReadable()) {
                    return requested;
                }
                String fileName = resourcePath.substring(resourcePath.lastIndexOf('/') + 1);
                if (fileName.contains(".")) {
                    return null;
                }
            }
            Resource index = location.createRelative("index.html");
            return index.exists() && index.isReadable() ? index : null;
        }
    }

    @Override
    public void configureDefaultServletHandling(DefaultServletHandlerConfigurer configurer) {
        // Serving static files using the Servlet container's default Servlet.
        configurer.enable();
    }

    @Override
    public void addFormatters(FormatterRegistry formatterRegistry) {
        // add your custom formatters
    }

    @Override
	public void addInterceptors(InterceptorRegistry registry) {
	    registry.addInterceptor(databaseAuthInterceptor()).addPathPatterns("/database/**","/sql/base/**", "/api/databases/**");

	    registry.addInterceptor(databaseBoardAuthInterceptor()).addPathPatterns( "/board/**" );

	    // 매니저 API 가 받은 DB(vconnid)가 그 매니저가 관리하는 DB 인지 확인
	    registry.addInterceptor(managerDbAuthInterceptor()).addPathPatterns("/api/manager/**");

	    registry.addInterceptor(languageInterceptor()).addPathPatterns("/login");
	}

    /**
     * @method  : databaseAuthInterceptor
     * @desc : database terceptor
     * @author   : ytkim
     * @date   : 2020. 4. 21.
     * @return
     */
    @Bean
    public DatabaseAuthInterceptor databaseAuthInterceptor() {
        return new DatabaseAuthInterceptor();
    }

    @Bean
    public ManagerDbAuthInterceptor managerDbAuthInterceptor() {
        // 서비스는 요청 때 꺼낸다(설정 클래스가 서비스 빈보다 먼저 만들어진다)
        return new ManagerDbAuthInterceptor(managerDbAccessServiceProvider);
    }

    @Bean
	public DatabaseBoardAuthInterceptor databaseBoardAuthInterceptor() {
		return new DatabaseBoardAuthInterceptor();
	}

    /**
     * @method  : languageInterceptor
     * @desc : 다국어 처리.
     * @author   : ytkim
     * @date   : 2020. 4. 21.
     * @return
     */
    @Bean
    public LanguageInterceptor languageInterceptor() {
    	return new LanguageInterceptor();
    }

    @Bean
    public LocaleResolver localeResolver()
    {
        // 세션 → 로그인 사용자 언어 → Accept-Language 순서(서버 메시지 다국어)
        final VarsqlLocaleResolver localeResolver = new VarsqlLocaleResolver();
        return localeResolver;
    }

    /**
     * multipart 설정. Spring 6 에서 commons-fileupload 리졸버가 제거되어 서블릿 표준 multipart 를 쓴다.
     * 업로드 크기 제한은 기존과 같이 varsql 설정(Configuration)의 값을 따른다.
     */
    @Bean
    public MultipartConfigElement multipartConfigElement() {
        com.varsql.core.configuration.Configuration config = com.varsql.core.configuration.Configuration.getInstance();
        File tempDir = new File(VarsqlConstants.UPLOAD_TEMP_PATH);
        if(!tempDir.exists()) {
        	tempDir.mkdirs();
        }
        MultipartConfigFactory mcf = new MultipartConfigFactory();
        mcf.setLocation(tempDir.getAbsolutePath());
        mcf.setFileSizeThreshold(DataSize.ofBytes(config.getFileUploadMaxInMemorySize()));
        // 설치 전에는 설정 파일이 없어 크기가 0 이다. 설치 화면의 JDBC 드라이버 jar(파일당 50MB, 5개)만큼만 받는다
        long maxFileSize = config.getFileUploadSizePerFile();
        long maxRequestSize = config.getFileUploadSize();
        if (maxFileSize <= 0) {
        	maxFileSize = 50L * 1024 * 1024;
        }
        if (maxRequestSize <= 0) {
        	maxRequestSize = maxFileSize * 5 + 1024 * 1024;
        }
        mcf.setMaxFileSize(DataSize.ofBytes(maxFileSize));
        mcf.setMaxRequestSize(DataSize.ofBytes(maxRequestSize));
        return mcf.createMultipartConfig();
    }

    @Bean(MultipartFilter.DEFAULT_MULTIPART_RESOLVER_BEAN_NAME)
    public MultipartResolver multipartResolver() {
       return new StandardServletMultipartResolver();
    }
    
    @Bean
    public ServletContextInitializer servletContextInitializer() {
        return new ServletContextInitializer() {
            @Override
            public void onStartup(ServletContext servletContext) throws ServletException {
            	servletContext.getSessionCookieConfig().setHttpOnly(true);
            	//servletContext.getSessionCookieConfig().setSecure(true);
                servletContext.getSessionCookieConfig().setName(SecurityConstants.JSESSION_ID_COOKIE_NAME);
            }
        };
    }
}
