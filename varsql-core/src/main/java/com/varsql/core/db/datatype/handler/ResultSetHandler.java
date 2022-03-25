package com.varsql.core.db.datatype.handler;

import java.sql.ResultSet;
import java.sql.SQLException;

public interface ResultSetHandler {
	default Object getValue(ResultSet rs, int columnIndex) throws SQLException {
		return rs.getObject(columnIndex);
	}
	
	default Object getValue(ResultSet rs, String columnLabel) throws SQLException {
		return rs.getObject(columnLabel);
	}
}

