package com.varsql.core.exception;

import com.varsql.core.common.code.VarsqlAppCode;
import com.daracl.common.constants.CodeEnumValue;

/**
 *
 * @FileName  : VarsqlRuntimeException.java
 * @프로그램 설명 :
 * @Date      : 2018. 4. 3.
 * @작성자      : ytkim
 * @변경이력 :
 */
public class VarsqlRuntimeException extends RuntimeException {

	private static final long serialVersionUID = 1L;

	private CodeEnumValue errorCode;
	private String errorMessage;
	/** 화면에 보일 다국어 메시지 키(nl/messages). 없으면 errorMessage 를 그대로 쓴다 */
	private String messageKey;
	private Object[] messageArgs = new Object[0];

	public VarsqlRuntimeException(CodeEnumValue errorCode) {
		this(errorCode, "");
	}

	public VarsqlRuntimeException(CodeEnumValue errorCode, String errorMessage) {
		this(errorCode, errorMessage, null);
	}

	public VarsqlRuntimeException(CodeEnumValue errorCode, Throwable exeception) {
		this(errorCode, exeception.getMessage(), exeception);
	}

	public VarsqlRuntimeException(CodeEnumValue errorCode, String errorMessage, Throwable exeception) {
		super(String.format("error code : %s %s", errorCode+"",  (errorMessage==null ? "": "message :" +  errorMessage)), exeception);
		setErrorCode(errorCode);
		this.errorMessage = errorMessage;
	}

	public CodeEnumValue getErrorCode() {
		return errorCode;
	}

	public void setErrorCode(CodeEnumValue errorCode) {
		this.errorCode = errorCode != null? errorCode : VarsqlAppCode.COMM_RUNTIME_ERROR;
	}

	public String getErrorMessage() {
		return errorMessage;
	}

	public void setErrorMessage(String errorMessage) {
		this.errorMessage = errorMessage;
	}

	/** 다국어 메시지 키와 인자({0}, {1} …)를 정한다. errorMessage 는 키를 찾지 못할 때 쓰는 기본 문구다 */
	public VarsqlRuntimeException withMessage(String messageKey, Object... messageArgs) {
		this.messageKey = messageKey;
		this.messageArgs = messageArgs == null ? new Object[0] : messageArgs.clone();
		return this;
	}

	public String getMessageKey() {
		return messageKey;
	}

	public Object[] getMessageArgs() {
		return messageArgs.clone();
	}
}
