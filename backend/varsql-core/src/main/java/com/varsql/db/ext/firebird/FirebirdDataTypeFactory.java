package com.varsql.db.ext.firebird;

import com.varsql.core.db.DBVenderType;
import java.sql.Types;

import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import com.varsql.core.db.datatype.DBColumnMetaInfo;
import com.varsql.core.db.datatype.DataTypeConfigInfo;
import com.varsql.core.db.datatype.VenderDataType;
import com.varsql.core.db.meta.MetaBeanConfig;

/**
 * Firebird 데이터 타입. JDBC 표준 타입을 쓴다. Firebird 만의 타입은 addDataType 으로 추가한다.
 */
@MetaBeanConfig(dbVenderType = DBVenderType.FIREBIRD, metaBean = FirebirdDBMeta.class, ddlBean = FirebirdDDLScript.class, dataTypeBean = FirebirdDataTypeFactory.class, tableDataEditorBean = FirebirdDataEditor.class)
public class FirebirdDataTypeFactory extends AbstractDataTypeFactory {

	public FirebirdDataTypeFactory() {
		// 길이를 붙이면 DDL 이 실행되지 않는 숫자 타입 : INTEGER(10), DOUBLE(53), REAL(24) 처럼 나오지 않게 길이 없는 타입으로 둔다
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("INTEGER").typeCode(Types.INTEGER).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("DOUBLE").typeCode(Types.DOUBLE).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("REAL").typeCode(Types.REAL).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));
	}
}
