package com.varsql.web.exception;

public class VarsqlTagException extends RuntimeException {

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
	public VarsqlTagException() {
		super();
	}
	/**
	 * @param s java.lang.String
	 */
	public VarsqlTagException(String s) {
		super(s);
	}
	/**
	 * @param s java.lang.String
	 */
	public VarsqlTagException(String s , Exception exeception) {
		super(s,exeception);
	}
	
	
	public VarsqlTagException(int errorCode,Exception exeception) {
		this(errorCode,null, exeception);
	}
	
	public VarsqlTagException(int errorCode, String messageCode ,Exception exeception) {
		this(errorCode, messageCode , null, exeception);
	}
	public VarsqlTagException(int errorCode,String messageCode,	String errorMessage, Exception exeception) {
		super(errorMessage, exeception);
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
