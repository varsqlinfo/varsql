package com.varsql.core.sql.template;

import static org.junit.jupiter.api.Assertions.assertNotNull;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.datatype.DefaultDataType;
import com.varsql.core.db.valueobject.ColumnInfo;
import com.varsql.core.db.valueobject.CommentInfo;
import com.varsql.core.db.valueobject.ConstraintInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLTemplateParam;
import com.varsql.core.sql.CommentType;
import com.varsql.core.sql.ConstraintType;
import com.varsql.core.sql.SQLTemplateCode;
import com.vartech.common.utils.VartechUtils;

class SQLTemplateFactoryTest {
	
	
	@Test
	void tableTest() {
		List<ConstraintInfo> keyList = new ArrayList<>();
		
		keyList.add(ConstraintInfo.builder().type(ConstraintType.PRIMARY.getType()).constraintName("TB_USER_PK").columnName("col1").ascOrDesc("A").build());
		keyList.add(ConstraintInfo.builder().type(ConstraintType.PRIMARY.getType()).constraintName("TB_USER_PK").columnName("col2").ascOrDesc("A").build());
		keyList.add(ConstraintInfo.builder().type(ConstraintType.UNIQUE.getType()).constraintName("TB_USER_UQ").columnName("col1").ascOrDesc("A").build());
		keyList.add(ConstraintInfo.builder().type(ConstraintType.UNIQUE.getType()).constraintName("TB_USER_UQ").columnName("col2").ascOrDesc("A").build());
		
		String tableName ="TB_USER"; 
		List<ColumnInfo> columnList = new ArrayList<>();
		
		ColumnInfo ci = new ColumnInfo();
		ci.setName("col1");
		ci.setTypeName(DefaultDataType.VARCHAR.getTypeName());
		ci.setTypeCode(DefaultDataType.VARCHAR.getTypeCode());
		ci.setLength(10);
		ci.setNullable("N");
		
		columnList.add(ci);
		
		ci = new ColumnInfo();
		ci.setName("col2");
		ci.setTypeCode(DefaultDataType.VARCHAR.getTypeCode());
		ci.setLength(50);
		ci.setNullable("Y");
		ci.setDefaultVal("test");;
		
		columnList.add(ci);
		
		ci = new ColumnInfo();
		ci.setName("REG_ID");
		ci.setTypeCode(DefaultDataType.VARCHAR.getTypeCode());
		ci.setLength(50);
		ci.setNullable("Y");
		ci.setDefaultVal("test");;
		
		columnList.add(ci);
		
		
		List<CommentInfo> commentsList = new ArrayList<>();
		
		commentsList.add(CommentInfo.builder().type(CommentType.TABLE.getType()).name(tableName).comment("Table comment").build());
		commentsList.add(CommentInfo.builder().type(CommentType.COLUMN.getType()).name("col1").item(columnList.get(0)).comment("Column comment").build());
		
		DDLTemplateParam param = DDLTemplateParam.builder()
		.keyList(keyList)
		.objectName(tableName)
		.columnList(columnList)
		.commentsList(commentsList)
		.build();
		

		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.TIBERO, SQLTemplateCode.TABLE.create, param);
		//String tempateSource = SQLTemplateFactory.getInstance().getTemplate(DBVenderType.SQLSERVER, SQLTemplateCode.TABLE.constraintKey);

		System.out.println(tempateSource);

		assertNotNull(tempateSource);

		
	}

	//@Test
	void testRender() {
		
		
		Map item = new HashMap();
		item.put("increment", 1);
		item.put("minValue", 1);
		item.put("maxValue", 99999999);
		
		DDLTemplateParam param = DDLTemplateParam.builder()
				.dbType(DBVenderType.CUBRID.getName())
				.schema("PUBLIC")
				.objectName("sequenceNm")
				.ddlOpt(new DDLCreateOption())
				.item(item)
			.build();
		
		String tempateSource = SQLTemplateFactory.getInstance().sqlRender(DBVenderType.H2, SQLTemplateCode.SEQUENCE.create, param);

		
		System.out.println(tempateSource);

		assertNotNull(tempateSource);
	}
	
	//@Test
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
