package com.varsql.db.ext.mysql;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import java.sql.ResultSet;
import java.sql.SQLException;

import com.varsql.core.db.datatype.DBColumnMetaInfo;
import com.varsql.core.db.datatype.DataExceptionReturnType;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DataTypeHandler;
import com.varsql.core.db.datatype.handler.ResultSetHandler;
import com.varsql.core.db.datatype.handler.ResultSetHandlers;
import com.varsql.core.db.datatype.DataTypeConfigInfo;
import com.varsql.core.db.datatype.DefaultDataType;
import com.varsql.core.db.datatype.VenderDataType;
import com.varsql.core.db.meta.MetaBeanConfig;

/**
 * Mysql data type
 * @author User
 *
 */
@MetaBeanConfig(dbVenderType = DBVenderType.MYSQL, metaBean = MysqlDBMeta.class, ddlBean = MysqlDDLScript.class, dataTypeBean = MysqlDataTypeFactory.class, executionPlanBean = MysqlExecutionPlan.class, tableDataEditorBean = MysqlDataEditor.class)
public class MysqlDataTypeFactory extends AbstractDataTypeFactory{
	
	// 버전별 데이타를 체크 하기위해서 버전을 받음. 
	public MysqlDataTypeFactory() {
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("VARCHAR").typeCode(DefaultDataType.VARCHAR.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.STRING).defaultSize(VARCHAR_DEFAULT_SIZE).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("TEXT").typeCode(DefaultDataType.CLOB.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TEXT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("NTEXT").typeCode(DefaultDataType.NCLOB.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TEXT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("TIME").typeCode(DefaultDataType.TIME_WITH_TIMEZONE.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.STRING).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("TIMESTAMP").typeCode(DefaultDataType.TIMESTAMP_WITH_TIMEZONE.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.DATE).build()));
		// BIT(n) : 드라이버가 byte[] 로 준다(화면에 qg== 같은 base64 로 보였다). 비트가 오른쪽에 붙으므로 오른쪽 정렬로 읽는다
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("BIT").typeCode(DefaultDataType.BIT.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.BIT)
			.dataTypeHandler(DataTypeHandler.builder().statementHandler(DefaultDataType.BIT.getStatementHandler()).resultSetHandler(ResultSetHandlers.bit(true)).build()).build()));
		// YEAR : 드라이버가 날짜(2026-01-01)로 준다. 연도 숫자로 읽는다. DATE 를 먼저 올려 타입 코드(DATE)로 찾을 때는 DATE 가 나오게 한다
		addDataType(DefaultDataType.DATE);
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("YEAR").typeCode(DefaultDataType.DATE.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT)
			.dataTypeHandler(DataTypeHandler.builder().resultSetHandler(new ResultSetHandler() {
				@Override
				public Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException {
					try {
						int year = rs.getInt(columnIndex);
						return rs.wasNull() ? null : year;
					}catch(SQLException e) {
						return rs.getString(columnIndex);
					}
				}
			}).build()).build()));
	}
}
