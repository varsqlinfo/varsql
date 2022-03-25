package com.varsql.core.db.datatype;

/**
 * 
*-----------------------------------------------------------------------------
* @fileName	: DBColumnMetaInfo.java
* @desc		: db data type의 메타 정보 처리에 필요한 클래스 
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2022. 3. 25. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public enum DBColumnMetaInfo {
	
	BIT(0, false, false)
	,INTEGER(1,true, false)
	,FLOAT(1, true, true)
	,DOUBLE(1, true, true)
	,BIGDECIMAL(1, true, true)
	,STRING(2, false, false)
	,DATE(3, false, false)
	,TIME(3, false, false)
	,TIMESTAMP(3, false, false)
	,CLOB(5, true, false)
	,BINARY(6, true, false)
	,ARRAY(7, true, false)
	,BLOB(8, true, false)
	,OTHER(99, false, false);
	
	private int typeNum;
	private boolean size;
	private boolean scale;
	
	DBColumnMetaInfo(int typeNum, boolean size, boolean scale){
		this.typeNum = typeNum;
		this.size = size;
		this.scale = scale;
	}
	
	public boolean isNumber() {
		return this.typeNum ==1;
	}
	
	public boolean isString() {
		return this.typeNum ==2;
	}
	
	public boolean isDate() {
		return this.typeNum ==3;
	}
	
	public boolean isClob() {
		return this.typeNum ==5;
	}
	
	public boolean isBinary() {
		return this.typeNum ==6;
	}
	
	public boolean isBlob() {
		return this.typeNum ==8;
	}
	
	public boolean isSize() {
		return size;
	}
	
	public boolean isScale() {
		return scale;
	}
	
		
}
