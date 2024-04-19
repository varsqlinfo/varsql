package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.assertFalse;

import java.io.IOException;
import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

class GridUtilsTest {

	//@Test
	void testKeys() {
		Set<String> aaa = new HashSet<>();
		boolean duplicateFlag = false; 
		for (int i = 0; i < 3000; i++) {
			String ukey = GridUtils.getAliasKey(i);
			
			if(aaa.contains(ukey)) {
				duplicateFlag = true; 
				break; 
			}else {
			//	System.out.println(i + " :: "+ ukey);
			}
			aaa.add(ukey);
		}
		
		assertFalse(duplicateFlag ," GridUtils key duplicate");
	}
	
	@Test
	void testKeys1() {
		PathMatchingResourcePatternResolver resolver = new PathMatchingResourcePatternResolver();
		try {
			//[c:\zzz\varsql-app-1.3.12\bin\catalina-tasks.xml]
			Resource[] resources = resolver.getResources("file:c:/zzz/*/**/*/*/*.xml");

			for (Resource resource : resources) {
				System.out.println(resource.getDescription());
			}
		} catch (IOException e) {
			// TODO Auto-generated catch block
			e.printStackTrace();
		}
	}

}
