package com.varsql.db.ext.sqlserver;

import java.sql.SQLException;
import java.sql.Statement;

import com.varsql.core.sql.AbstractStatementSetter;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.type.SQLCommandType;

public class SqlserverStatementSetter extends AbstractStatementSetter {
	@Override
	public void setMaxRow(Statement stmt, int maxRow, SqlSource tmpSqlSource) throws SQLException {
		if(tmpSqlSource.getCommand().isSelectCommand()) {
			if(tmpSqlSource.getQuery().indexOf("into") < 1) {
				stmt.setMaxRows(maxRow);
			}
		}else if(SQLCommandType.OTHER.equals( tmpSqlSource.getCommand())) {
			stmt.setMaxRows(maxRow);
		}
	}
}
