package com.varsql.core.db.util;

import org.apache.commons.lang3.math.NumberUtils;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DefaultDataType;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.daracl.common.utils.StringUtils;

/**
 *
 * @FileName  : DbMetaUtils.java
 * @프로그램 설명 : type util
 * @Date      : 2018. 4. 5.
 * @작성자      : ytkim
 * @변경이력 :
 */
public final class DbMetaUtils {
	/**
	 * @method  : getDefaultValue
	 * @desc : ddl default value
	 * @author   : ytkim
	 * @date   : 2021. 3. 2.
	 * @param columnDef
	 * @param dataTypeInfo
	 * @param onlyChar
	 * @return
	 */
	/** IN 목록 한 묶음 크기(Oracle 은 IN 안에 1000개까지) */
	public static final int NAME_CHUNK_SIZE = 1000;

	/**
	 * 객체 이름을 IN 목록 묶음(최대 1000개씩)으로 나눈다.
	 * mapper 는 #{name} 으로 바인딩하므로 이름을 따옴표로 감싸거나 SQL 에 붙이지 않는다(작은따옴표가 든 이름, SQL injection 방지).
	 */
	public static List<List<String>> nameChunks(Collection<String> names) {
		List<List<String>> chunks = new ArrayList<>();
		if (names == null) return chunks;
		List<String> chunk = new ArrayList<>();
		for (String name : names) {
			if (name == null) continue;
			chunk.add(name);
			if (chunk.size() == NAME_CHUNK_SIZE) {
				chunks.add(chunk);
				chunk = new ArrayList<>();
			}
		}
		if (!chunk.isEmpty()) chunks.add(chunk);
		return chunks;
	}

	public static List<List<String>> nameChunks(String... names) {
		return names == null ? new ArrayList<>() : nameChunks(java.util.Arrays.asList(names));
	}

	public static String getDefaultValue(String columnDef, DataType dataTypeInfo, boolean onlyChar) {

		if(StringUtils.isBlank(columnDef)) {
			return "";
		}

		if(columnDef.toUpperCase().startsWith("DEFAULT")){
			return columnDef;
		}else{
			if(DefaultDataType.OTHER.equals(dataTypeInfo)) {
				if(!NumberUtils.isCreatable(columnDef)) {
					columnDef = "'"+columnDef+"'";
				}
			}else if (dataTypeInfo.getJDBCDataTypeMetaInfo().isString() && !columnDef.startsWith("'")){
				columnDef = "'"+columnDef+"'";
			}
			
			return " DEFAULT " +columnDef;
		}
	}
	/**
	 * @method  : getNotNullValue
	 * @desc : ddl null value
	 * @author   : ytkim
	 * @date   : 2021. 3. 2.
	 * @param nullable
	 * @return
	 */
	public static String getNotNullValue(String nullable) {
		if ("NO".equalsIgnoreCase(nullable) || "N".equalsIgnoreCase(nullable)) {
			return " NOT NULL ";
		}
		return "";
	}
	
	/**
	 * standard data type
	 * 
	 * @example
	 * TIMESTAMP(6) -> TIMESTAMP
	 * 
	 * @param typeName
	 * @return
	 */
	public static String getTypeName(String typeName) {
		if(typeName.indexOf("(") > -1) {
			return typeName.replaceAll("\\(.*\\)", "").trim();
		}
		return typeName;
	}
		
	/**
	 * 스키마 목록
	 * @param dpi
	 * @return
	 * @throws SQLException
	 */
	public static List<String> schemaList(DatabaseParamInfo dpi) throws SQLException {
		
		MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(dpi.getDbType());
		
		DBVenderType venderType = DBVenderType.getDBType(dpi.getType());
		
		if(venderType.isUseDatabaseName()) {
			return dbMetaEnum.getDatabases(dpi);
		}else {
			return dbMetaEnum.getSchemas(dpi);
		}
	}
	
	public static boolean isSchemaView(DatabaseParamInfo dataParamInfo) {
		return dataParamInfo.isSchemaViewYn();
	}

}
