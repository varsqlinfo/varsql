package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.sql.SQLTemplateCode;

class SQLTemplateFactoryTest {

	@Test
	void getInstanceReturnsSingleton() {
		assertSame(SQLTemplateFactory.getInstance(), SQLTemplateFactory.getInstance());
	}

	@Test
	void sqlRenderFillsObjectNameIntoSelectTemplate() {
		DDLTemplateParam param = DDLTemplateParam.builder().objectName("T1").build();

		String sql = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.OTHER, SQLTemplateCode.TABLE.select, param);

		assertEquals("select * from T1", sql);
	}

	@Test
	void getTemplateReturnsRawTemplateTextForKnownVendor() {
		String template = SQLTemplateFactory.getInstance().getTemplate(DBVenderType.OTHER, SQLTemplateCode.TABLE.select);

		assertEquals("select * from ${objectName}", template);
	}

	@Test
	void sqlRenderResolvesVendorSpecificTemplateFile() {
		DDLTemplateParam param = DDLTemplateParam.builder().objectName("T1").build();

		String sql = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.H2, SQLTemplateCode.TABLE.select, param);

		assertEquals("select * from T1", sql);
	}
}
