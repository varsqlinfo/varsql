package com.varsql.core.changeset.data;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.varsql.core.changeset.beans.ChangeLogDTO;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.util.SQLResultSetUtils;

public class ChangeSetDataDB implements ChangeSetData{
	private final String selectQuery = "select ID, TYPE, VERSION, HASH, STATE from VTDATABASE_CHANGELOG order by APPLIED_DT desc ";
	
	private final String insertQuery = "insert into VTDATABASE_CHANGELOG ( "
			+ "    ID, "
			+ "    TYPE, "
			+ "    VERSION, "
			+ "    HASH, "
			+ "    APPLIED_DT, "
			+ "    DESCRIPTION, "
			+ "    APPLY_SQL, "
			+ "    REVERT_SQL, "
			+ "    STATE, "
			+ "    SQL_LOG "
			+ " ) values ( "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    CURRENT_TIMESTAMP, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ? "
			+ ")";
	
	private ConnectionInfo connectionInfo;
	public ChangeSetDataDB(ConnectionInfo connectionInfo) {
		this.connectionInfo = connectionInfo;
	}
	
	private Connection getConnection() throws ClassNotFoundException, SQLException {

		DBVenderType dbType = DBVenderType.getDBType(connectionInfo.getType());
		try {
			Class.forName(dbType.getDriverClass());
		} catch (ClassNotFoundException e) {
			// 드라이버 버전에 따라 클래스 이름이 다르다(mysql 등). 이미 등록된 드라이버를 DriverManager 가 찾는다
		}

		return DriverManager.getConnection(connectionInfo.getUrl(), connectionInfo.getUsername(),
				connectionInfo.getPassword());
	}


	@Override
	public Map history() throws Exception {
		Map changeLogInfo = new LinkedHashMap<>();
		try(Connection conn = getConnection();
			PreparedStatement pstmt = conn.prepareStatement(selectQuery);
			ResultSet rs = pstmt.executeQuery()){
			
			List<Map> result = SQLResultSetUtils.resultList(rs, connectionInfo.getType());
			
			// db 에 따라 컬럼 이름의 대소문자가 다르다(PostgreSQL 은 소문자). 키를 대문자로 맞춘다
			result.forEach(item->{
				Map upperItem = new LinkedHashMap<>();
				item.forEach((key, value) -> upperItem.put(String.valueOf(key).toUpperCase(), value));
				changeLogInfo.put(upperItem.get("HASH"), upperItem);
			});
		}
		
		return changeLogInfo; 
	}


	@Override
	public boolean addLog(ChangeLogDTO dto) throws Exception {
		try(Connection conn = getConnection();
			PreparedStatement pstmt = conn.prepareStatement(insertQuery)){
			pstmt.setObject(1, dto.getId());
			pstmt.setObject(2, dto.getType());
			pstmt.setObject(3, dto.getVersion());
			pstmt.setObject(4, dto.getHash());
			pstmt.setObject(5, dto.getDescription());
			pstmt.setObject(6, dto.getApplySql());
			pstmt.setObject(7, dto.getRevertSql());
			pstmt.setObject(8, dto.getState());
			pstmt.setObject(9, dto.getSqlLog());
			
			return pstmt.execute();
		}
	}
	
	
}
