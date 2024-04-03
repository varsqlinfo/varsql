package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;

class ResourceUtilsTest {

	@Test
	void test() {
		Resource resource =ResourceUtils.getResource("classpath:config/dbConfig.xml");
		assertNotNull(resource);
	}

}
