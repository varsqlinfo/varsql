package com.varsql.db.ext.derby;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.session.SqlSession;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.MapperObjectDBMeta;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.IndexInfo;
import com.varsql.core.db.valueobject.ObjectColumnInfo;
import com.varsql.core.db.valueobject.ObjectInfo;

/**
 * Derby 메타 정보.
 * 테이블 / 뷰는 JDBC 표준 메타(DatabaseMetaData)로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는
 * 시스템 카탈로그 조회(db/ext/derbyMapper.xml)로 읽는다.
 * 인덱스 컬럼은 카탈로그(SYS.SYSCONGLOMERATES.DESCRIPTOR)에 컬럼 번호로만 있어 JDBC 의 getIndexInfo 로 읽는다.
 */
public class DerbyDBMeta extends MapperObjectDBMeta {

	public DerbyDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory);
	}

	@Override
	public List<ObjectInfo> getFunctionMetadata(DatabaseParamInfo dataParamInfo, String... functionNames) throws Exception {
		return fillArguments(dataParamInfo, super.getFunctionMetadata(dataParamInfo, functionNames), true);
	}

	@Override
	public List<ObjectInfo> getProcedureMetadata(DatabaseParamInfo dataParamInfo, String... procedureNames) throws Exception {
		return fillArguments(dataParamInfo, super.getProcedureMetadata(dataParamInfo, procedureNames), false);
	}

	/**
	 * 함수 / 프로시저의 인자와 반환 타입을 채운다.
	 * Derby 카탈로그에는 인자 표가 없어 JDBC 표준 메타(getFunctionColumns / getProcedureColumns)로 읽는다.
	 */
	private List<ObjectInfo> fillArguments(DatabaseParamInfo dataParamInfo, List<ObjectInfo> objects, boolean function) throws Exception {
		if (objects == null || objects.isEmpty()) return objects;

		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			for (ObjectInfo object : objects) {
				object.setType(function ? "FUNCTION" : "PROCEDURE");
				readArguments(sqlSession.getConnection(), dataParamInfo.getSchema(), object, function);
			}
		}
		return objects;
	}

	/** 객체 하나의 인자(순서대로)와 반환 타입을 읽어 넣는다 */
	static void readArguments(Connection conn, String schema, ObjectInfo object, boolean function) throws SQLException {
		List<ObjectColumnInfo> colList = new ArrayList<ObjectColumnInfo>();
		DatabaseMetaData meta = conn.getMetaData();

		try (ResultSet rs = function ? meta.getFunctionColumns(null, schema, object.getName(), null) : meta.getProcedureColumns(null, schema, object.getName(), null)) {
			while (rs.next()) {
				int kind = rs.getInt("COLUMN_TYPE");
				String typeName = rs.getString("TYPE_NAME");

				if (kind == (function ? DatabaseMetaData.functionReturn : DatabaseMetaData.procedureColumnReturn)) {
					object.setReturnType(typeName);
					continue;
				}
				// 결과 집합의 컬럼(table function 등)은 인자가 아니다
				if (kind == (function ? DatabaseMetaData.functionColumnResult : DatabaseMetaData.procedureColumnResult)) continue;

				ObjectColumnInfo oci = new ObjectColumnInfo();
				oci.setNo(colList.size() + 1);
				oci.setName(rs.getString("COLUMN_NAME"));
				oci.setTypeName(typeName);
				oci.setColumnType(argumentMode(kind, function));
				colList.add(oci);
			}
		}
		object.setColList(colList);
	}

	/** 인자 방향(IN / OUT / INOUT) */
	static String argumentMode(int kind, boolean function) {
		if (kind == (function ? DatabaseMetaData.functionColumnOut : DatabaseMetaData.procedureColumnOut)) return "OUT";
		if (kind == (function ? DatabaseMetaData.functionColumnInOut : DatabaseMetaData.procedureColumnInOut)) return "INOUT";
		return "IN";
	}

	@Override
	public List<IndexInfo> getIndexMetadata(DatabaseParamInfo dataParamInfo, String... indexNames) throws Exception {
		setObjectNameList(dataParamInfo, indexNames);

		List<IndexInfo> reval = new ArrayList<IndexInfo>();
		try (SqlSession sqlSession = SQLManager.getInstance().getSqlSession(dataParamInfo.getVconnid());) {
			List<Map<String, Object>> indexTables = sqlSession.selectList("indexTableList", dataParamInfo);

			for (Map<String, Object> row : indexTables) {
				String indexName = String.valueOf(row.get("INDEX_NAME"));
				String tableName = String.valueOf(row.get("TABLE_NAME"));

				List<Map<String, Object>> columns = indexColumns(sqlSession.getConnection(), dataParamInfo.getSchema(), tableName, indexName);

				IndexInfo indexInfo = new IndexInfo();
				indexInfo.setName(indexName);
				indexInfo.setTblName(tableName);
				indexInfo.setType(columns.isEmpty() ? "" : String.valueOf(columns.get(0).get("type")));

				List<ObjectColumnInfo> colList = new ArrayList<ObjectColumnInfo>();
				for (Map<String, Object> column : columns) {
					ObjectColumnInfo oci = new ObjectColumnInfo();
					oci.setName(String.valueOf(column.get("columnName")));
					oci.setNo((Integer) column.get("ordinalPosition"));
					oci.setAscOrdesc(String.valueOf(column.get("ascOrDesc")));
					colList.add(oci);
				}
				indexInfo.setColList(colList);
				reval.add(indexInfo);
			}
		}
		return reval;
	}

	/**
	 * 인덱스 하나의 컬럼 줄(순서대로). DDL 템플릿의 인덱스 항목과 같은 키를 쓴다.
	 * tableName, objectName, columnName, ordinalPosition, ascOrDesc(ASC / DESC), type(UQ 면 unique)
	 */
	static List<Map<String, Object>> indexColumns(Connection conn, String schema, String tableName, String indexName) throws SQLException {
		Map<Integer, Map<String, Object>> byPosition = new LinkedHashMap<Integer, Map<String, Object>>();

		try (ResultSet rs = conn.getMetaData().getIndexInfo(null, schema, tableName, false, false)) {
			while (rs.next()) {
				if (!indexName.equals(rs.getString("INDEX_NAME"))) continue;

				Map<String, Object> column = new HashMap<String, Object>();
				column.put("tableName", tableName);
				column.put("objectName", indexName);
				column.put("columnName", rs.getString("COLUMN_NAME"));
				column.put("ordinalPosition", rs.getInt("ORDINAL_POSITION"));
				column.put("ascOrDesc", "D".equalsIgnoreCase(rs.getString("ASC_OR_DESC")) ? "DESC" : "ASC");
				column.put("type", rs.getBoolean("NON_UNIQUE") ? "" : "UQ");
				byPosition.put(rs.getInt("ORDINAL_POSITION"), column);
			}
		}

		List<Map<String, Object>> reval = new ArrayList<Map<String, Object>>(byPosition.values());
		reval.sort((a, b) -> ((Integer) a.get("ordinalPosition")).compareTo((Integer) b.get("ordinalPosition")));
		return reval;
	}
}
