package com.varsql.core.db.datatype;

public interface DataTypeFactory {
	public DataType getDataType(int sqlType);
	
	public DataType getDataType(String typeName);
}
