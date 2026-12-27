package com.varsql.db.ext.postgresql;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import com.varsql.core.db.datatype.DBColumnMetaInfo;
import com.varsql.core.db.datatype.DataTypeConfigInfo;
import com.varsql.core.db.datatype.DefaultDataType;
import com.varsql.core.db.datatype.VenderDataType;
import com.varsql.core.db.meta.MetaBeanConfig;

/**
 * Postgresql data type
 * 
 * @author ytkim
 *
 */
@MetaBeanConfig(dbVenderType = DBVenderType.POSTGRESQL, metaBean = PostgresqlDBMeta.class, ddlBean = PostgresqlDDLScript.class, dataTypeBean = PostgresqlDataTypeFactory.class, executionPlanBean = PostgresqlExecutionPlan.class, tableDataEditorBean = PostgresqlDataEditor.class)
public class PostgresqlDataTypeFactory extends AbstractDataTypeFactory{
	
	// 버전별 데이타를 체크 하기위해서 버전을 받음. 
	public PostgresqlDataTypeFactory() {
		
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("character varying").typeCode(DefaultDataType.VARCHAR.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.STRING).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("character").typeCode(DefaultDataType.CHAR.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.STRING).build()));
		//addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("double precision").typeCode(DefaultDataType.FLOAT.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.FLOAT).build()));
		//addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("bigserial").typeCode(DefaultDataType.INTEGER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.NUMERIC).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("box").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("bytea").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("cidr").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("circle").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("inet").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("interval").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("line").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("lseg").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("macaddr").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("money").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("path").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("point").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("polygon").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("serial").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("tsquery").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("tsvector").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("txid_snapshot").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("uuid").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.OTHER).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("text").typeCode(DefaultDataType.CLOB.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TEXT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("timestamp without time zone").typeCode(DefaultDataType.TIMESTAMP_WITH_TIMEZONE.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TIMESTAMP).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("json").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TEXT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("jsonb").typeCode(DefaultDataType.OTHER.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.TEXT).build()));
		
	}

	/**
	 * SQL 결과의 칼럼 형은 드라이버가 주는 이름(int4 등)으로 찾는다(typeCode 0).
	 * 이 이름을 모르면 숫자가 문자열로 처리되어 그리드 정렬 · 숫자 표시가 달라진다(2026-12-25 확인).
	 * 형 목록(typeCode 기준)에는 넣지 않고 이름만 표준 형으로 바꿔 준다 — DDL 변환의 형 이름에 영향을 주지 않기 위해서다.
	 */
	@Override
	public com.varsql.core.db.datatype.DataType getDataType(int typeCode, String typeName) {
		if(typeCode == 0 && typeName != null) {
			switch (typeName.toLowerCase()) {
				case "int2": return DefaultDataType.SMALLINT;
				case "int4": return DefaultDataType.INTEGER;
				case "int8": return DefaultDataType.BIGINT;
				case "float4": return DefaultDataType.REAL;
				case "float8": return DefaultDataType.DOUBLE;
				default: break;
			}
		}
		return super.getDataType(typeCode, typeName);
	}
}
