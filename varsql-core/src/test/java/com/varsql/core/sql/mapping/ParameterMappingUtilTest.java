package com.varsql.core.sql.mapping;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.pattern.convert.ConvertResult;
import com.varsql.core.test.BaseTest;

class ParameterMappingUtilTest extends BaseTest{

	@Test
	void testSQLPARAM() {
		ParameterMappingUtil pmu = new ParameterMappingUtil();
		String cont = getResourceContent("/query/sqlParam.txt");

		Map<String,String> data = new HashMap<>();
		data.put("item1", "asdf");
		data.put("page_id", "test");
		ConvertResult convertResult = pmu.sqlParameter(DBVenderType.OTHER, cont,data, "?" );

		List<ParameterMapping> sqlList = (List<ParameterMapping>) convertResult.getParameterInfo();
		System.out.println(sqlList);
		System.out.println("###########cont#############");
		System.out.println(cont);
		System.out.println("###########result start#############");
		System.out.println(convertResult.getCont());
		System.out.println("###########result end#############");
		assertTrue(sqlList.size() == 3, " sql parameter size not equal \n"+sqlList);

		assertEquals(sqlList.get(0).getProperty(), "schema");
	}
	
	@Test
	void testSQLPARAM2() {
		ParameterMappingUtil pmu = new ParameterMappingUtil();
		String cont = getResourceContent("/query/sqlParam2.txt");
		
		Map<String,String> data = new HashMap<>();
		data.put("searchVal", "11");
		data.put("test", "테스트임");
		ConvertResult convertResult = pmu.sqlParameter(DBVenderType.ORACLE, cont,data, "?" );
		
		List<ParameterMapping> sqlList = (List<ParameterMapping>) convertResult.getParameterInfo();
		System.out.println(sqlList);
		System.out.println("###########cont#############");
		System.out.println(cont);
		System.out.println("###########result start#############");
		System.out.println(convertResult.getCont());
		System.out.println("###########result end#############");
		assertTrue(sqlList.size() == 1, " sql parameter size not equal \n"+sqlList);
		
		assertEquals(sqlList.get(0).getProperty(), "searchVal");
	}
	
	//@Test
	void testSQLPARAM3() {
		ParameterMappingUtil pmu = new ParameterMappingUtil();
		String cont = getResourceContent("/query/sqlParam3.txt");
		
		Map<String,String> data = new HashMap<>();
		data.put("searchVal", "11");
		data.put("test", "테스트임");
		ConvertResult convertResult = pmu.sqlParameter(DBVenderType.ORACLE, cont,data, "?" );
		
		List<ParameterMapping> sqlList = (List<ParameterMapping>) convertResult.getParameterInfo();
		System.out.println(sqlList);
		System.out.println("###########cont#############");
		System.out.println(cont);
		System.out.println("###########result start#############");
		System.out.println(convertResult.getCont());
		System.out.println("###########result end#############");
		assertTrue(sqlList.size() == 1, " sql parameter size not equal \n"+sqlList);
		
		assertEquals(sqlList.get(0).getProperty(), "searchVal");
	}
}
