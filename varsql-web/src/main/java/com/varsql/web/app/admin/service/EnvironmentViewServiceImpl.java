package com.varsql.web.app.admin.service;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.TreeMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.core.configuration.Configuration;
import com.varsql.web.common.service.AbstractService;

/**
 * -----------------------------------------------------------------------------
* @fileName		: EnvironmentViewServiceImpl.java
* @desc		: 설정 환경 정보 보기
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2025. 10. 10. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
public class EnvironmentViewServiceImpl  extends AbstractService{
	private final Logger logger = LoggerFactory.getLogger(EnvironmentViewServiceImpl.class);
	
	/**
	 * app config info
	 * @return
	 */
	public Map appConfigInfo() {
		Map<String, Object> combinedMap = new TreeMap<>();
		
		
		Configuration configInstance = Configuration.getInstance();

        // 제외할 메서드 이름 목록
        Set<String> excludeMethods = new HashSet<>();
        excludeMethods.add("getInstance");
        excludeMethods.add("getMailConfigBean");
        excludeMethods.add("getVarsqlDB");


        // 클래스 정보
        Class<?> clazz = configInstance.getClass();

        for (Method method : clazz.getMethods()) {
            String methodName = method.getName();
            
            if(!methodName.startsWith("get")) continue;

            // 필터 조건
            boolean isDeclaredHere = method.getDeclaringClass().equals(clazz);
            boolean isPublic = Modifier.isPublic(method.getModifiers());
            boolean isNoArg = method.getParameterCount() == 0;
            boolean isNotExcluded = !excludeMethods.contains(methodName);
            
            methodName = methodName.replace("get", "");

            if (isDeclaredHere && isPublic && isNoArg && isNotExcluded) {
                try {
                    Object result = method.invoke(configInstance);
                    combinedMap.put(methodName, result);
                } catch (Exception e) {
                	combinedMap.put(methodName, "Error: " + e.getMessage());
                }
            }
        }
        
		combinedMap.put("db", Configuration.getInstance().getVarsqlDB());
		combinedMap.put("mail", Configuration.getInstance().getMailConfigBean());
		
		return combinedMap; 
	}

	/**
	 * os 환경 설정 정보 보기
	 * 
	 * @return
	 */
	public Map osEnvInfo() {
		Map<String, String> envVars = System.getenv();
		Map<String, String> combinedMap = new TreeMap<>(); // TreeMap은 key 기준으로 정렬
		combinedMap.putAll(envVars);
		
		return combinedMap;
	}
	
	/**
	 * java 설정 정보 보기
	 * @return
	 */
	public Map javaEnvInfo() {
		Properties sysProps = System.getProperties();
		
		Map<String, String> combinedMap = new TreeMap<>(); 
		for (String key : sysProps.stringPropertyNames()) {
			combinedMap.put(key, sysProps.getProperty(key));
		}

		return combinedMap;
	}
}