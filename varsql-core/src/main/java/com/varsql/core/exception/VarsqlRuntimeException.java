package com.varsql.core.exception;

import com.varsql.core.common.code.VarsqlAppCode;

/**
 *
 * @FileName  : VarsqlRuntimeException.java
 * @프로그램 설명 :
 * @Date      : 2018. 4. 3.
 * @작성자      : ytkim
 * @변경이력 :
 */
public class VarsqlRuntimeException extends RuntimeException {

	/**
	 *
	 */
	private static final long serialVersionUID = 1L;

	private int errorCode;
	private String errorMessage;
	private String messageCode;

	/**
	 *
	 */
	public VarsqlRuntimeException() {
		super();
	}
	
	/**
	 * @param s java.lang.String
	 */
	public VarsqlRuntimeException(String s) {
		this(s, null);
	}
	/**
	 * @param s java.lang.String
	 */
	public VarsqlRuntimeException(String s, Exception exeception) {
		this(VarsqlAppCode.COMM_RUNTIME_ERROR.code(), exeception, s);
	}

	public VarsqlRuntimeException(int errorCode,Exception exeception) {
		this(errorCode, exeception, null);
	}

	public VarsqlRuntimeException(int errorCode, Exception exeception, String errorMessage) {
		this(errorCode, exeception, errorMessage , null);
	}
	public VarsqlRuntimeException(int errorCode, Exception exeception, String errorMessage, String messageCode) {
		
		super(String.format("error code : %s %s %s", errorCode+"", (messageCode==null?"": "message code : " +  messageCode) , (errorMessage==null?"": "message :" +  errorMessage)), exeception);
		this.errorCode=errorCode ;
		this.messageCode=messageCode;
		this.errorMessage = errorMessage;
	}

	public int getErrorCode() {
		return errorCode;
	}

	public void setErrorCode(int errorCode) {
		this.errorCode = errorCode;
	}

	public String getMessageCode() {
		return messageCode;
	}

	public void setMessageCode(String messageCode) {
		this.messageCode = messageCode;
	}

	public String getErrorMessage() {
		return errorMessage;
	}

	public void setErrorMessage(String errorMessage) {
		this.errorMessage = errorMessage;
	}
}
