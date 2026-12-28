package com.varsql.core.configuration;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class ConfigurationTest {

	@Test
	void testConfigurationFile() {
		assertEquals(Configuration.getInstance().getDbType(), "h2");
	}

	@Test
	void testConnObject() {
		assertNotNull(Configuration.getInstance().getVarsqlDB(), "varsql db info");
	}


	/** 설치 경로의 config/application.properties 를 Spring Boot 가 읽도록 기동할 때 위치를 알려 준다(없으면 넘어간다) */
	@Test
	void springConfigLocationPointsToInstallConfig() {
		org.junit.jupiter.api.Assertions.assertEquals("optional:file:C:/varsql home/config/", ConfigurationFilePath.springConfigLocation("C:/varsql home"));
		ConfigurationFilePath.getInstance().setSystemProperties();
		String location = System.getProperty(ConfigurationFilePath.SPRING_CONFIG_LOCATION_KEY);
		org.junit.jupiter.api.Assertions.assertNotNull(location);
		if(System.getenv("SPRING_CONFIG_ADDITIONAL_LOCATION") == null) {
			org.junit.jupiter.api.Assertions.assertTrue(location.endsWith("/config/"), location);
		}
	}
}
