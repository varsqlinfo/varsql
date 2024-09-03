package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.sql.DDLTemplateCode;
import com.varsql.core.test.BaseTest;
import com.vartech.common.utils.VartechUtils;

class DDLTemplateFactorySybaseTest extends BaseTest{

	@Test
	void testIndexRender() {

		String columnListStr = getResourceContent("/db/ddl/index-ddl-data.json");

		DDLTemplateParam param = VartechUtils.jsonStringToObject(columnListStr, DDLTemplateParam.class);

		String tempateSource = DDLTemplateFactory.getInstance().render(DBVenderType.SYBASE, DDLTemplateCode.INDEX.create, param);

//		System.out.println("-----index ddl start------");
//		System.out.println(SQLTemplateFactory.getInstance().getTemplate(DBVenderType.SYBASE, SQLTemplateCode.INDEX.create));
//		System.out.println(tempateSource);
//		System.out.println("-----index ddl end------");

		assertNotNull(tempateSource);
	}

	//@Test
	void testTemplate() {
		String tempateSource = DDLTemplateFactory.getInstance().getTemplate(DBVenderType.SYBASE, DDLTemplateCode.TABLE.create);

		System.out.println(tempateSource);

		assertNotNull(tempateSource);
	}
	@Test
	void testTableRender() {

		String columnListStr = getResourceContent("/db/ddl/table-ddl-data.json");

		DDLTemplateParam param = VartechUtils.jsonStringToObject(columnListStr,DDLTemplateParam.class);

		String tempateSource = DDLTemplateFactory.getInstance().render(DBVenderType.SYBASE, DDLTemplateCode.TABLE.create, param);

		System.out.println("-----table ddl start------");
		System.out.println(tempateSource);
		System.out.println("-----table ddl end------");

		assertNotNull(tempateSource);
	}




}
