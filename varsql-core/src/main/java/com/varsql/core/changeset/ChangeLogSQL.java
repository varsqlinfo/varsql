package com.varsql.core.changeset;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.varsql.core.changeset.beans.ChangeLogDTO;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.sql.util.SQLResultSetUtils;

public class ChangeLogSQL {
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
	
	/**
	 * select change log
	 * @param connectionInfo 
	 * @param connection
	 * @return 
	 * @throws SQLException 
	 */
	public Map selectLog(Connection conn, ConnectionInfo connectionInfo) throws SQLException {
		Map changeLogInfo = new LinkedHashMap<>();
		try(PreparedStatement pstmt = conn.prepareStatement(selectQuery);
				ResultSet rs = pstmt.executeQuery()){
			
			List<Map> result = SQLResultSetUtils.resultSetHandler(rs, connectionInfo.getType());
			
			result.forEach(item->{
				changeLogInfo.put(item.get("HASH"), item);
			});
			
			
		}
		
		return changeLogInfo; 
		
	}
	
	
	/**
	 * insert change log
	 *  
	 * @param conn
	 * @param dto
	 * @throws ClassNotFoundException
	 * @throws SQLException
	 */
	public void insertSQL(Connection conn, ChangeLogDTO dto) throws ClassNotFoundException, SQLException {
		try(PreparedStatement pstmt = conn.prepareStatement(insertQuery)){
			pstmt.setObject(1, dto.getId());
			pstmt.setObject(2, dto.getType());
			pstmt.setObject(3, dto.getVersion());
			pstmt.setObject(4, dto.getHash());
			pstmt.setObject(5, dto.getDescription());
			pstmt.setObject(6, dto.getApplySql());
			pstmt.setObject(7, dto.getRevertSql());
			pstmt.setObject(8, dto.getState());
			pstmt.setObject(9, dto.getSqlLog());
			
			pstmt.execute();
		}
		
	}
	
	
}
