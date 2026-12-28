package com.varsql.core.configuration;

import java.io.File;


/**
 *
 * @FileName : ConfigurationFilePath.java
 * @작성자 	 : ytkim
 * @Date	 : 2014. 2. 28.
 * @프로그램설명: 
 * @변경이력	:
 */
public class ConfigurationFilePath extends AbstractConfiguration{
	
	private static class ConfigurationFilePathHolder{
        private static final ConfigurationFilePath instance = new ConfigurationFilePath();
    }

	public static ConfigurationFilePath getInstance() {
		return ConfigurationFilePathHolder.instance;
    }

	/**
	 * system 프로퍼티 셋팅
	 *
	 * @method : setSystemProperties
	 */
	public void setSystemProperties() {
		//log back 경로 설정
		File file = new File(VARSQL_INSTALL_PATH, LOGBACK_XML_FILE);
		
		if(file != null && file.exists()) {
			System.setProperty("logback.configurationFile", file.getAbsolutePath());
		}
		
		String catalinaHome = System.getProperty("catalina.home" ,"");

		if("".equals(catalinaHome)) {
			System.setProperty(Constants.RUNTIME_KEY, "local");
			System.setProperty(Constants.CONFIG_PROPERTY_KEY, getInstallRoot());
			System.setProperty("spring.devtools.restart.enabled", "true");
			System.setProperty("spring.devtools.livereload.enable", "true");
		}

		setH2BindAddress();
		setSpringConfigLocation();
	}

	/** Spring Boot 가 설정 파일을 더 찾을 위치를 정하는 시스템 프로퍼티 */
	public static final String SPRING_CONFIG_LOCATION_KEY = "spring.config.additional-location";

	/**
	 * 설치 경로의 config/application.properties 를 Spring Boot 가 읽게 한다(war 안의 기본 값 위에 겹쳐 읽는다).
	 * Spring Boot 는 실행한 폴더의 ./config 만 찾으므로, 설치 경로(com.varsql.resource.root)를 기준으로 위치를 알려 준다.
	 * 파일이 없으면 war 안의 값만 쓴다(optional). 명령줄 인자(--server.port 등)는 이 파일보다 앞선다.
	 * -Dspring.config.additional-location 이나 환경 변수 SPRING_CONFIG_ADDITIONAL_LOCATION 으로 직접 지정했으면 그 값을 쓴다.
	 */
	private void setSpringConfigLocation() {
		if(System.getProperty(SPRING_CONFIG_LOCATION_KEY) == null && System.getenv("SPRING_CONFIG_ADDITIONAL_LOCATION") == null) {
			System.setProperty(SPRING_CONFIG_LOCATION_KEY, springConfigLocation(VARSQL_INSTALL_PATH));
		}
	}

	/** 설치 경로의 config 폴더를 가리키는 Spring 설정 위치. 끝의 / 는 폴더라는 뜻이다 */
	public static String springConfigLocation(String installRoot) {
		return "optional:file:" + installRoot + "/config/";
	}

	/**
	 * 내장 H2(AUTO_SERVER=TRUE)가 여는 TCP 서버를 이 PC 안(127.0.0.1)으로만 연다.
	 * 지정하지 않으면 H2 는 DB 를 열 때마다 PC 의 네트워크 주소로 이름을 역조회하는데(NetUtils.getHostName),
	 * DNS 에 이름이 없는 PC 에서는 한 번에 5초쯤 걸려 서버 기동과 DB 첫 접속이 느려진다(2026-12-24 측정: 4.5~5초, 127.0.0.1 은 0초).
	 * AUTO_SERVER 는 같은 PC 의 다른 프로세스가 같은 DB 파일을 열 때 쓰므로 127.0.0.1 로 충분하고, 포트를 네트워크에 열지 않는다.
	 * -Dh2.bindAddress 로 직접 지정했으면 그 값을 쓴다.
	 */
	private void setH2BindAddress() {
		if(System.getProperty("h2.bindAddress") == null) {
			System.setProperty("h2.bindAddress", "127.0.0.1");
		}
	}
}
