package com.varsql.core.configuration;

import java.util.HashMap;
import java.util.Map;

import javax.xml.xpath.XPath;
import javax.xml.xpath.XPathFactory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.core.io.support.ResourcePatternResolver;

import com.varsql.core.db.DBType;


/**
 *
 * @FileName : Configuration.java
 * @작성자 	 : ytkim
 * @Date	 : 2014. 2. 28.
 * @프로그램설명: varsql 관련 설정값 읽는 클래스.
 * @변경이력	:
 */
public class PreferencesDataFactory{
	private final static Logger logger = LoggerFactory.getLogger(Configuration.class);

	XPath xpath = XPathFactory.newInstance().newXPath();

	private final String TEMPLATE_PACKAGE= "classpath*:db/preferences/pref*.xml";

	private Map<String ,String> defaultPreferencesInfo = new HashMap<String,String>();
	
	private static class ConfigurationHolder{
        private static final PreferencesDataFactory instance = new PreferencesDataFactory();
    }

	public static PreferencesDataFactory getInstance() {
		return ConfigurationHolder.instance;
    }

	private PreferencesDataFactory(){
		initialize();
	}

	protected void initialize() {
		try{
			initConfig();
		}catch(Exception e){
			logger.error(this.getClass().getName(), e);
			throw new RuntimeException(e);
		}
	}

	/**
	 * initialize config file
	 * @Method Name  : initConfig
	 * @Author : ytkim
	 * @Method desc :
	 * @History :
	 * @throws Exception
	 */
	private void initConfig() throws Exception {
		logger.debug("default preferences template file path : {}, prefix : {} ", TEMPLATE_PACKAGE);
		
		ClassLoader cl = Thread.currentThread().getContextClassLoader(); 
		ResourcePatternResolver resolver = new PathMatchingResourcePatternResolver(cl);
		Resource[] resources = resolver.getResources(TEMPLATE_PACKAGE) ;
		for (Resource resource: resources){
			System.out.println(resource.getFilename());
		}
	}
	
	
	public static void main(String[] args) {
		PreferencesDataFactory.getInstance();
	}
}
