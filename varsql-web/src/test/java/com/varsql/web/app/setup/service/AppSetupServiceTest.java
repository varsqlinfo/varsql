package com.varsql.web.app.setup.service;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.dataformat.xml.XmlMapper;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.web.dto.setup.SampleDBSqlVO;
import com.vartech.common.io.RESOURCE_TYPE;

public class AppSetupServiceTest {

	@Test
	void installTest() throws Exception {
		XmlMapper xmlMapper = new XmlMapper();
		 // XML 데이터를 Java 객체로 변환
		SampleDBSqlVO person = xmlMapper.readValue(ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath("db/test/testdb-info.xml")), SampleDBSqlVO.class);
		
		assertNotNull(person.getProviderFileInfo(),"ProviderFileInfo is null");
		assertNotNull(person.getProviderInfo(),"ProviderInfo is null");
		assertNotNull(person.getConnectionInfo(),"ConnectionInfo is null");

	}

}
