package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.io.IOException;

import org.junit.jupiter.api.Test;

import com.vartech.common.io.Resource;

class ResourceUtilsTest {

	@Test
	void test() {
		try {
			Resource resource = ResourceUtils.getResource("classpath:config/dbConfig.xml");
			assertNotNull(resource);
		} catch (IOException e) {
			// TODO Auto-generated catch block
			e.printStackTrace();
		}
		
	}

}
