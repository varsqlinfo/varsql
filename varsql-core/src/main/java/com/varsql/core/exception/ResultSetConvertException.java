package com.varsql.core.exception;

import java.sql.SQLException;

import com.varsql.core.sql.builder.SqlSourceResultVO;

/**
*
* @FileName  : VarsqlResultConvertException.java
* @Date      : 2020. 11. 12.
* @작성자      : ytkim
* @변경이력 :
* @프로그램 설명 : varsql result convert exception
*/
public class ResultSetConvertException extends RuntimeException {

	/**
	 * 
	 */
	private static final long serialVersionUID = 1L;
	
	private int errorCode;
	private SqlSourceResultVO  ssrv;
	
	/**
	 * 
	 */
	public ResultSetConvertException() {
		super();
	}
	
	public ResultSetConvertException(int errorCode, SQLException exeception) {
		super(exeception);
		this.errorCode=errorCode ;
	}
	
	public ResultSetConvertException(int errorCode, SqlSourceResultVO ssrv, SQLException exeception) {
		super(exeception);
		this.errorCode=errorCode ;
		this.ssrv = ssrv;
	}

	public int getErrorCode() {
		return errorCode;
	}

	public void setErrorCode(int errorCode) {
		this.errorCode = errorCode;
	}

	public SqlSourceResultVO getSsrv() {
		return ssrv;
	}

	public void setSsrv(SqlSourceResultVO ssrv) {
		this.ssrv = ssrv;
	}
	
	

}
