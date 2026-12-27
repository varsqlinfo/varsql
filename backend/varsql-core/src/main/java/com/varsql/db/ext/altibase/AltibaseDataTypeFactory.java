package com.varsql.db.ext.altibase;

import com.varsql.core.db.DBVenderType;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;

import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import com.varsql.core.db.datatype.DBColumnMetaInfo;
import com.varsql.core.db.datatype.DataExceptionReturnType;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DataTypeConfigInfo;
import com.varsql.core.db.datatype.DataTypeHandler;
import com.varsql.core.db.datatype.DefaultDataType;
import com.varsql.core.db.datatype.VenderDataType;
import com.varsql.core.db.datatype.handler.ResultSetHandler;
import com.varsql.core.db.datatype.handler.ResultSetHandlers;
import com.varsql.core.db.meta.MetaBeanConfig;

/**
 * Altibase 데이터 타입. JDBC 표준 타입을 쓴다. Altibase 만의 타입은 addDataType 으로 추가한다.
 */
@MetaBeanConfig(dbVenderType = DBVenderType.ALTIBASE, metaBean = AltibaseDBMeta.class, ddlBean = AltibaseDDLScript.class, dataTypeBean = AltibaseDataTypeFactory.class, tableDataEditorBean = AltibaseDataEditor.class)
public class AltibaseDataTypeFactory extends AbstractDataTypeFactory {

	public AltibaseDataTypeFactory() {
		// 길이를 붙이면 DDL 이 실행되지 않는 숫자 타입 : INTEGER(10), DOUBLE(53), REAL(24) 처럼 나오지 않게 길이 없는 타입으로 둔다
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("INTEGER").typeCode(Types.INTEGER).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("DOUBLE").typeCode(Types.DOUBLE).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("REAL").typeCode(Types.REAL).jdbcDataTypeMetaInfo(DBColumnMetaInfo.INT).build()));

		// DATE : 시분초까지 가진다(드라이버 타입 코드도 TIMESTAMP). 날짜만 읽으면 시간이 잘린다
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("DATE").typeCode(DefaultDataType.TIMESTAMP.getTypeCode()).jdbcDataTypeMetaInfo(DBColumnMetaInfo.DATE).build()));

		// BYTE / VARBYTE / NIBBLE : 드라이버 고유 타입 코드(20001 / 20003 / 20002). 드라이버가 주는 16진 글자로 보여 준다
		addDataType(text("BYTE", 20001, DBColumnMetaInfo.BINARY));
		addDataType(text("NIBBLE", 20002, DBColumnMetaInfo.BINARY));
		addDataType(text("VARBYTE", 20003, DBColumnMetaInfo.BINARY));
		// BIT / VARBIT : getObject 는 드라이버 고유 객체(AltibaseBitSet)다. 비트 문자열(1010)로 읽는다. VARBIT 은 넣은 길이만큼만 나온다
		addDataType(text("BIT", Types.BIT, DBColumnMetaInfo.BIT));
		addDataType(text("VARBIT", -100, DBColumnMetaInfo.BIT));

		// GEOMETRY : 결과 컬럼의 타입 이름이 BINARY(타입 코드 10003)로 온다. 스트림으로 읽을 수 없어(Type mismatch) 조회 전체가 실패하므로 바이트로 읽어 문구만 보여 준다
		addDataType(new VenderDataType(DataTypeConfigInfo.builder().typeName("BINARY").typeCode(10003).jdbcDataTypeMetaInfo(DBColumnMetaInfo.BINARY)
			.dataTypeHandler(DataTypeHandler.builder().statementHandler(DefaultDataType.BINARY.getStatementHandler()).resultSetHandler(new ResultSetHandler() {
				@Override
				public Object getValue(DataType dataType, ResultSet rs, int columnIndex, DataExceptionReturnType dert, boolean isFormatValue) throws SQLException {
					return rs.getBytes(columnIndex) == null ? null : "GEOMETRY BINARY";
				}
			}).build()).build()));
	}

	/** 드라이버가 주는 글자 그대로 읽는 타입 */
	private static VenderDataType text(String typeName, int typeCode, DBColumnMetaInfo metaInfo) {
		return new VenderDataType(DataTypeConfigInfo.builder().typeName(typeName).typeCode(typeCode).jdbcDataTypeMetaInfo(metaInfo)
			.dataTypeHandler(DataTypeHandler.builder().statementHandler(DefaultDataType.VARBINARY.getStatementHandler()).resultSetHandler(ResultSetHandlers.text()).build()).build());
	}
}
