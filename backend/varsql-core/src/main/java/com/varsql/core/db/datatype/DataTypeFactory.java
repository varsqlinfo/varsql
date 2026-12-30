package com.varsql.core.db.datatype;

import java.util.List;

public interface DataTypeFactory {
	public DataType getDataType(int typeCode, String typeName);

	/**
	 * 이 DB 에서 쓸 수 있는 데이터 타입 이름(화면의 타입 자동 완성용).
	 * DB 고유 타입(addDataType 으로 올린 것)이 먼저, 그 뒤에 공통 타입(DefaultDataType)이 온다.
	 */
	public List<String> getDataTypeNames();
}
