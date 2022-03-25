package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.sql.SQLTemplateCode;
import com.varsql.core.test.BaseTest;
import com.vartech.common.utils.VartechUtils;

class SQLTemplateFactorySybaseTest extends BaseTest{

	@Test
	void testIndexRender() {
		Map param =  new HashMap();
		//param.put("ddlOption", new DDLCreateOption());

		DDLCreateOption ddlOption = new DDLCreateOption();

		param.put("ddlOpt", ddlOption);
		param.put("schema", "schemaTest");
		param.put("objectName", "test_table_21085315141");


		String columnListStr = getResourceContent("/db/ddl/index-ddl-data.json");

		List listMap = VartechUtils.jsonStringToObject(columnListStr, List.class);

		param.put("items", listMap);

		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.SYBASE, SQLTemplateCode.INDEX.create, param);


		System.out.println("-----index ddl start------");
		System.out.println(SQLTemplateFactory.getInstance().getTemplate(DBVenderType.SYBASE, SQLTemplateCode.INDEX.create));
		System.out.println(tempateSource);
		System.out.println("-----index ddl end------");

		assertNotNull(tempateSource);
	}



	//@Test
	void testTemplate() {
		String tempateSource = SQLTemplateFactory.getInstance().getTemplate(DBVenderType.SYBASE, SQLTemplateCode.TABLE.create);

		System.out.println(tempateSource);

		assertNotNull(tempateSource);
	}
	//@Test
	void testTableRender() {

		String columnListStr = getResourceContent("/db/ddl/table-ddl-data.json");

		Map param = VartechUtils.jsonStringToObject(columnListStr, HashMap.class);

		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.SYBASE, SQLTemplateCode.TABLE.create, param);

		System.out.println("-----table ddl start------");
		System.out.println(tempateSource);
		System.out.println("-----table ddl end------");

		assertNotNull(tempateSource);
	}




}
