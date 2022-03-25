package com.varsql.core.db.datatype;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

public abstract class AbstractDataTypeFactory implements DataTypeFactory {
	protected AbstractDataTypeFactory() {};
	
	private ConcurrentMap<Object , DataType> venderDataType = new ConcurrentHashMap<Object , DataType>();
	
	public DataType getDataType(int sqlType) {
		if(venderDataType.containsKey(sqlType)) {
			return venderDataType.get(sqlType);
		}
		
		return DefaultDataType.getDataType(sqlType);
	}
	
	public DataType getDataType(String typeName) {
		if(venderDataType.containsKey(typeName)) {
			return venderDataType.get(typeName);
		}
		return DefaultDataType.getDataType(typeName);
	}
	
	public void addDataType(DataType dataType) {
		if(!venderDataType.containsKey(dataType.getTypeCode()) && !venderDataType.containsKey(dataType.getTypeName().toUpperCase())) {
			venderDataType.put(dataType.getTypeCode(), dataType);
			venderDataType.put(dataType.getTypeName().toUpperCase(), dataType);
		}
	};
}
