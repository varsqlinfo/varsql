package com.varsql.db.ext.mssql;

import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import com.varsql.core.db.datatype.DBColumnMetaInfo;
import com.varsql.core.db.datatype.VenderDataType;

/**
 * 
 * @FileName  : MssqlDataTypeFactory.java
 * @프로그램 설명 : mssql data type
 * @Date      : 2022. 3. 18. 
 * @작성자      : ytkim
 * @변경이력 :
 */
public class MssqlDataTypeFactory extends AbstractDataTypeFactory{
	
	public MssqlDataTypeFactory() {
		
		addDataType(new VenderDataType("TEXT", 0, DBColumnMetaInfo.CLOB));
		addDataType(new VenderDataType("NTEXT", 0, DBColumnMetaInfo.CLOB));
		addDataType(new VenderDataType("DATETIME2", 0, DBColumnMetaInfo.DATE));
	}
}
