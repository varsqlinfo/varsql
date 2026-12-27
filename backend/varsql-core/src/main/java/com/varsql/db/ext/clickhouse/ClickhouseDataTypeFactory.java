package com.varsql.db.ext.clickhouse;

import com.varsql.core.db.DBVenderType;

import com.varsql.core.db.datatype.AbstractDataTypeFactory;
import com.varsql.core.db.meta.MetaBeanConfig;

/**
 * ClickHouse 데이터 타입. JDBC 표준 타입을 쓴다. ClickHouse 만의 타입은 addDataType 으로 추가한다.
 */
@MetaBeanConfig(dbVenderType = DBVenderType.CLICKHOUSE, metaBean = ClickhouseDBMeta.class, ddlBean = ClickhouseDDLScript.class, dataTypeBean = ClickhouseDataTypeFactory.class, tableDataEditorBean = ClickhouseDataEditor.class)
public class ClickhouseDataTypeFactory extends AbstractDataTypeFactory {
}
