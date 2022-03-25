package com.varsql.core.db.datatype;

import org.apache.commons.lang3.Validate;

import com.varsql.core.db.datatype.handler.ResultSetHandler;
import com.varsql.core.db.datatype.handler.StatementHandler;

public class VenderDataType implements DataType{
	
	@SuppressWarnings("unused")
	private VenderDataType(){};
	
	private String typeName;
	private int typeCode;
	private DBColumnMetaInfo jdbcDataTypeMetaInfo;
	private StatementHandler statementHandler;
	private ResultSetHandler resultSetHandler;
	
	public VenderDataType(String typeName, int typeCode, DBColumnMetaInfo jdbcDataTypeMetaInfo){
		this(typeName, typeCode, jdbcDataTypeMetaInfo, null);
	};
	public VenderDataType(String typeName, int typeCode, DBColumnMetaInfo jdbcDataTypeMetaInfo, StatementHandler statementHandler){
		this(typeName, typeCode, jdbcDataTypeMetaInfo, statementHandler, null); 
	};
	public VenderDataType(String typeName, int typeCode, DBColumnMetaInfo jdbcDataTypeMetaInfo, StatementHandler statementHandler, ResultSetHandler resultSetHandler){
		Validate.notNull(typeName, "typeName can't be null");
		
		this.typeName = typeName; 
		this.typeCode = typeCode; 
		this.jdbcDataTypeMetaInfo = jdbcDataTypeMetaInfo; 
		
		if(statementHandler == null) {
			statementHandler = DefaultDataType.OTHER.getStatementHandler();
		}
		
		if(resultSetHandler == null) {
			resultSetHandler = DefaultDataType.OTHER.getResultSetHandler();
		}
	};

	@Override
	public int getTypeCode() {
		return this.typeCode;
	}

	@Override
	public String getTypeName() {
		return this.typeName;
	}

	@Override
	public DBColumnMetaInfo getJDBCDataTypeMetaInfo() {
		return this.jdbcDataTypeMetaInfo;
	}

	@Override
	public StatementHandler getStatementHandler() {
		return this.statementHandler;
	}

	@Override
	public ResultSetHandler getResultSetHandler() {
		return this.resultSetHandler;
	}
}
