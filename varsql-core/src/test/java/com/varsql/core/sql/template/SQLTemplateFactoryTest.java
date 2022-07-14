package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.sql.SQLTemplateCode;
import com.vartech.common.utils.VartechUtils;

class SQLTemplateFactoryTest {

	@Test
	void testRender() {
		Map param = new HashMap();

		param.put("ddlOption", new DDLCreateOption());

		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.CUBRID, SQLTemplateCode.SEQUENCE.create, param);


		System.out.println("11111111111");
		System.out.println(tempateSource);
		System.out.println("11111111111");

		assertNotNull(tempateSource);
	}
	
	@Test
	void constraintKeyTest() {
		Map param = new HashMap();
		
		param.put("keyList", VartechUtils.jsonStringToObject("[{ \"CONSTRAINT_NAME\" : \"TB_USER_PK\", \"COLUMN_NAME\" : \"VIEW_ID\",  \"TYPE\" : \"PK\",  \"DESCENDING\" : \"A\"},\r\n"
				+ "{\"CONSTRAINT_NAME\" : \"TB_USER_PK\", \"COLUMN_NAME\" : \"VIEW_ID2\", \"TYPE\" : \"PK\", \"DESCENDING\" : \"A\"},"
				+ "			 { \"CONSTRAINT_NAME\" : \"TB_USER_UQ\", \"COLUMN_NAME\" : \"USER_ID\", \"TYPE\" : \"UQ\", \"DESCENDING\" : \"A\"}]", ArrayList.class));
		param.put("objectName","TB_USER");

		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.SQLSERVER, SQLTemplateCode.TABLE.constraintKey, param);
		//String tempateSource = SQLTemplateFactory.getInstance().getTemplate(DBVenderType.SQLSERVER, SQLTemplateCode.TABLE.constraintKey);

		System.out.println("111111tempateSource11111");
		System.out.println(tempateSource);
		System.out.println("111111tempateSource11111");

		assertNotNull(tempateSource);

		
	}

}
