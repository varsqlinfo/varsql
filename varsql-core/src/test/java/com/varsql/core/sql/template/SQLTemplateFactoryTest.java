package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.sql.SQLTemplateCode;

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

}
