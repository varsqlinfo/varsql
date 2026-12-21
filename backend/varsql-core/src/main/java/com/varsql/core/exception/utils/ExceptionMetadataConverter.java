package com.varsql.core.exception.utils;

import java.util.HashMap;
import java.util.Map;

import com.daracl.sql.dynamic.DynamicSqlException;

public final class ExceptionMetadataConverter {
	
	private ExceptionMetadataConverter() {}
	
	public static Map<String,Object> dynamicSqlException(DynamicSqlException dse) {
		Map<String,Object> errorInfo =new HashMap<String, Object>();
		errorInfo.put("type", dse.getType().name());
		errorInfo.put("expression", dse.getExpression());
		errorInfo.put("location", dse.getLocation());
		errorInfo.put("messaage", dse.getMessage());
		errorInfo.put("detail", dse.getDetail());
		
		return errorInfo;
		
	}

}
