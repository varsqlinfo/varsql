package com.varsql.core.db.meta;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.ibatis.session.SqlSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.mybatis.SQLManager;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.daracl.common.utils.StringUtils;

/**
 * 테이블 FK(외래 키) 관계 조회. ERD 보기에서 쓴다.
 *
 * JDBC 표준 메타(DatabaseMetaData.getImportedKeys)만 써서 DB 종류와 상관없이 읽는다.
 * 사용자 DB 에는 아무것도 만들거나 바꾸지 않는다.
 */
public final class ForeignKeyMeta {

	private static final Logger logger = LoggerFactory.getLogger(ForeignKeyMeta.class);

	private ForeignKeyMeta() {
	}

	/**
	 * 스키마의 모든 테이블 FK.
	 *
	 * @param dpi 접속 정보와 스키마(database 이름을 쓰는 DB 는 database)
	 * @return 컬럼 하나가 한 줄 : fkName, fkTable, fkColumn, pkSchema, pkTable, pkColumn, keySeq
	 */
	public static List<Map<String, Object>> getForeignKeys(DatabaseParamInfo dpi) throws SQLException {
		List<Map<String, Object>> result = new ArrayList<>();

		// mysql 처럼 database 이름을 쓰는 DB 는 catalog, 그 밖에는 schema 로 찾는다
		boolean useDatabaseName = DBVenderType.getDBType(dpi.getType()).isUseDatabaseName();
		String catalog = useDatabaseName ? (StringUtils.isBlank(dpi.getSchema()) ? dpi.getDatabaseName() : dpi.getSchema()) : null;
		String schema = useDatabaseName ? null : dpi.getSchema();

		try (SqlSession session = SQLManager.getInstance().getSqlSession(dpi.getVconnid())) {
			Connection conn = session.getConnection();
			DatabaseMetaData dbmd = conn.getMetaData();

			List<String> tables = new ArrayList<>();
			try (ResultSet rs = dbmd.getTables(catalog, schema, "%", new String[] { "TABLE" })) {
				while (rs.next()) {
					tables.add(rs.getString("TABLE_NAME"));
				}
			}

			for (String table : tables) {
				try (ResultSet rs = dbmd.getImportedKeys(catalog, schema, table)) {
					while (rs.next()) {
						Map<String, Object> row = new LinkedHashMap<>();
						row.put("fkName", rs.getString("FK_NAME"));
						row.put("fkTable", rs.getString("FKTABLE_NAME"));
						row.put("fkColumn", rs.getString("FKCOLUMN_NAME"));
						row.put("pkSchema", useDatabaseName ? rs.getString("PKTABLE_CAT") : rs.getString("PKTABLE_SCHEM"));
						row.put("pkTable", rs.getString("PKTABLE_NAME"));
						row.put("pkColumn", rs.getString("PKCOLUMN_NAME"));
						row.put("keySeq", rs.getInt("KEY_SEQ"));
						result.add(row);
					}
				} catch (SQLFeatureNotSupportedException e) {
					// FK 메타를 주지 않는 드라이버 : 관계 없이 테이블만 그린다
					logger.debug("getImportedKeys not supported : {}", e.getMessage());
					break;
				} catch (SQLException e) {
					// 테이블 하나를 읽지 못해도(권한 등) 나머지는 계속 읽는다
					logger.debug("getImportedKeys fail table : {}, message : {}", table, e.getMessage());
				}
			}
		}
		return result;
	}
}
