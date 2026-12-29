package com.varsql.core.sql.beans;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.varsql.core.sql.util.ConnectionSocketCloser;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

/**
 * -----------------------------------------------------------------------------
* @fileName		: SqlExecuteBean.java
* @desc		: sql execute bean
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2022. 1. 16. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Getter
@Setter
@Builder
public class ExecuteStatementInfo {
	
	@JsonIgnore
	private Connection conn;
	
	@JsonIgnore
	private Statement statement;
	
	private String sql;
	
	@Override
	public String toString() {

		return new StringBuilder()
				.append(" statement : ").append(statement)
				.append(", sql : ").append(sql)
				.toString();
	}

	public void abortConnection() throws SQLException {
		if(this.conn != null) {
			// 부르는 쪽 스레드에서 바로 정리한다(호출마다 스레드 풀을 만들면 끝나지 않는 스레드가 남는다)
			this.conn.abort(Runnable::run);
		}
		
	}

	/**
	 * 커넥션의 물리 소켓을 닫는다(abort 도 듣지 않을 때의 마지막 수단).
	 *
	 * @return 소켓을 찾아 닫았으면 true
	 */
	public boolean closeConnectionSocket() {
		return ConnectionSocketCloser.close(this.conn);
	}
}

