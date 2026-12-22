package com.varsql.web.exception.handler;

import java.io.IOException;
import java.io.Writer;
import java.sql.SQLException;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.exception.ConnectionException;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.common.service.CommonLogService;
import com.varsql.web.exception.BlockingUserException;
import com.varsql.web.exception.BoardNotFoundException;
import com.varsql.web.exception.BoardPermissionException;
import com.varsql.web.exception.DataDownloadException;
import com.varsql.web.exception.DatabaseBlockingException;
import com.varsql.web.exception.DatabaseInvalidException;
import com.varsql.web.exception.DatabaseNotFoundException;
import com.varsql.web.exception.VarsqlAccessDeniedException;
import com.varsql.web.exception.VarsqlAppException;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.constants.CodeEnumValue;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.HttpUtils;
import com.daracl.common.utils.DaraclReflectionUtils;
import com.daracl.common.utils.DaraclUtils;

/**
 * exception handler
* 
* @fileName	: GlobalExceptionHandler.java
* @author	: ytkim
 */
@ControllerAdvice
public class GlobalExceptionHandler{

	private static final String ERROR_FORWARD_ATTR = GlobalExceptionHandler.class.getName() + ".ERROR_FORWARD";

	private final Logger logger = LoggerFactory.getLogger("appErrorLog");

	@Autowired
	private CommonLogService commonLogService;

	/**
	 * sql exception 처리.
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=SQLException.class)
	public void sqlExceptionHandler(SQLException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("sqlExceptionHandler",ex);

		CodeEnumValue result = ResultStatusCode.ERROR;

		exceptionRequestHandle(ex, request, response ,result,"connError");
	}


	/**
	 * var sql error 처리.
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=VarsqlAppException.class)
	public void varsqlAppExceptionHandler(VarsqlAppException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("VarsqlAppException",ex);

		CodeEnumValue result = ex.getErrorCode();

		exceptionRequestHandle(ex, request, response ,result);
	}

	/**
	 * app runtime error
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=VarsqlRuntimeException.class)
	public void varsqlRuntimeExceptionHandler(VarsqlRuntimeException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("varsqlRuntimeException",ex);

		CodeEnumValue result = ex.getErrorCode();

		exceptionRequestHandle(ex, request, response ,result);
	}

	/**
	 * 커넥션 에러.
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=ConnectionException.class)
	public void connectionExceptionHandler(ConnectionException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("connectionException",ex);

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result,"connError");
	}

	/**
	 * db connection exception
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=ConnectionFactoryException.class)
	public void connectionFactoryExceptionHandler(ConnectionFactoryException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("connectionFactoryException",ex);

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result,"connCreateError");
	}
	
	/**
	 * database not found
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=DatabaseNotFoundException.class)
	public void databaseNotFoundExceptionHandler(DatabaseNotFoundException ex, HttpServletRequest request, HttpServletResponse response){
		
		insertExceptionLog("databaseNotFoundException",ex);
		
		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result,"databaseNotFoundException");
	}

	/**
	 * database invalid exception
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=DatabaseInvalidException.class)
	public void databaseInvalidExceptionHandler(DatabaseInvalidException ex, HttpServletRequest request, HttpServletResponse response){

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result, "invalidDatabase");
	}

	/**
	 * 접근 체한
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=VarsqlAccessDeniedException.class)
	public void varsqlAccessDeniedExceptionHandler(VarsqlAccessDeniedException ex, HttpServletRequest request, HttpServletResponse response){

		// 권한 없음은 FORBIDDEN 으로 내려 화면이 일반 오류와 구별하게 한다(예전에는 ERROR)
		CodeEnumValue result = ResultStatusCode.FORBIDDEN;
		exceptionRequestHandle(ex, request, response ,result,"error403");
	}

	/**
	 * database 차단
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=DatabaseBlockingException.class)
	public void databaseBlockingExceptionHandler(DatabaseBlockingException ex, HttpServletRequest request, HttpServletResponse response){

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result,"blockingDatabase");
	}

	/**
	 * 차단된 사용자
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=BlockingUserException.class)
	public void blockingUserExceptionHandler(BlockingUserException ex, HttpServletRequest request, HttpServletResponse response){

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result,"blockingUser");
	}



	/**
	 * runtime 에러 처리.
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	/** 없는 대상(core NotFoundException)은 500 이 아니라 NOT_FOUND 로 답한다 */
	@ExceptionHandler(value=com.varsql.core.exception.NotFoundException.class)
	public void notFoundExceptionHandler(com.varsql.core.exception.NotFoundException ex, HttpServletRequest request, HttpServletResponse response){
		exceptionRequestHandle(ex, request, response, ResultStatusCode.NOT_FOUND);
	}

	@ExceptionHandler(value=RuntimeException.class)
	public void runtimeExceptionHandler(RuntimeException ex, HttpServletRequest request, HttpServletResponse response){

		CodeEnumValue result = null;

		exceptionRequestHandle(ex, request, response ,result);
	}

	/**
	 * class  not found exception 처리.
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value= {ClassNotFoundException.class, NoClassDefFoundError.class})
	public void classExceptionHandler(ClassNotFoundException ex, HttpServletRequest request, HttpServletResponse response){

		insertExceptionLog("classExceptionHandler",ex);

		CodeEnumValue result = null;
		exceptionRequestHandle(ex, request, response ,result);
	}
	
	/**
	 * 로그 추가. 
	 * 
	 * @param string
	 * @param ex
	 */
	private void insertExceptionLog(String string, Throwable ex) {
		commonLogService.insertExceptionLog("sqlExceptionHandler",ex);
	}

	@ExceptionHandler(value=Exception.class)
	public void exceptionHandler(Exception ex, HttpServletRequest request, HttpServletResponse response){

		exceptionRequestHandle(ex, request, response, null);
	}

	/**
	 * file upload error
	 * 
	 * @param request
	 * @param ex
	 * @return
	 */
	@ExceptionHandler(MultipartException.class)
    public @ResponseBody ResponseResult<?> multipartexceptionHandler(HttpServletRequest request, Throwable ex) {

        HttpStatus status = getStatus(request);

        return VarsqlUtils.failResult(ResultStatusCode.valueOf(status.value()), null, ex.getMessage());
    }

	/**
	 *  404
	 *  
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class}) // Spring 6.1+: 없는 정적 리소스는 NoResourceFoundException
    public void noHandlerFoundExceptionHandler(Exception ex,HttpServletRequest request, HttpServletResponse response) {

		CodeEnumValue result = null;
		exceptionRequestHandle(ex,request, response ,result , "error404");
    }

    /**
     * missing parameter exception
     * 
     * @param ex
     * @param request
     * @param response
     */
	@ExceptionHandler(value=MissingServletRequestParameterException.class)
	public void missingServletRequestParameterExceptionHandler(Exception ex,HttpServletRequest request, HttpServletResponse response){

		logger.error("missingServletRequestParameterExceptionHandler:{}",ex.getMessage() , ex);

		exceptionRequestHandle(ex, request, response, null, "error403");
	}

	/**
	 * data download exception
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=DataDownloadException.class)
	public void dataDownloadExceptionHandler(DataDownloadException ex, HttpServletRequest request, HttpServletResponse response){
		exceptionRequestHandle(ex, request, response, null, "dataDownloadError");
	}

	/**
	 * board not found exception
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=BoardNotFoundException.class)
	public void boardNotFoundException(BoardNotFoundException ex, HttpServletRequest request, HttpServletResponse response){
		exceptionRequestHandle(ex, request, response, null, "boardError");
	}
	
	/**
	 * board permission 
	 * 
	 * @param ex
	 * @param request
	 * @param response
	 */
	@ExceptionHandler(value=BoardPermissionException.class)
	public void boardPermissionException(BoardPermissionException ex, HttpServletRequest request, HttpServletResponse response){
		exceptionRequestHandle(ex, request, response, null, "boardError");
	}

	private void exceptionRequestHandle(Exception ex, HttpServletRequest request, HttpServletResponse response, CodeEnumValue resultCode) {
		exceptionRequestHandle(ex, request, response, resultCode, "error500");
	}

	/**
	 * 예외 응답 처리. AJAX 요청이면 ResponseResult(header 만) JSON, 아니면 에러 화면으로 forward 한다.
	 * 응답 메시지는 여기서 정한다(관리자는 예외 메시지 포함). varhub GlobalExceptionHandler 와 같은 방식.
	 *
	 * @param resultCode 응답 결과 코드. null 이면 예외의 getErrorCode() 값(없으면 ERROR)을 쓴다
	 */
	private void exceptionRequestHandle(Exception ex, HttpServletRequest request, HttpServletResponse response, CodeEnumValue resultCode, String pageName) {

		logger.error("exceptionRequestHandle exception class : {}, url : {}, parameter : {} ", ex.getClass(), request.getRequestURL(), HttpUtils.getServletRequestParam(request));
		logger.error("exceptionRequestHandle {}, {} ",request.getMethod(), ex.getMessage() , ex);

		CodeEnumValue errorCode = ResultStatusCode.ERROR;

		if(resultCode == null) {
			if(DaraclReflectionUtils.hasMethod(ex.getClass(), "getErrorCode")) {
				try {
					Object obj = DaraclReflectionUtils.invokeMethod(ex, "getErrorCode", new Object[0]);
					if(obj != null) {
						errorCode = (CodeEnumValue)obj;
					}
				}catch(Exception e) {
					logger.error("getErrorCode error : {}", e.getMessage(), e);
				}
			}
		}else {
			errorCode = resultCode;
		}

		if(VarsqlUtils.isAjaxRequest(request)){
			response.setContentType(VarsqlConstants.JSON_CONTENT_TYPE);
			response.setStatus(HttpStatus.OK.value());

			if(ex instanceof DataDownloadException) {
				response.setStatus(HttpStatus.INTERNAL_SERVER_ERROR.value());
			}

			CodeEnumValue responseCode = errorCode == null ? ResultStatusCode.ERROR : errorCode;

			String messageKey = messageKey(ex, pageName);
			String resultMessage = localizedMessage(request, ex, messageKey, responseCode);

			ResponseResult<?> result = ResponseResult.of(ResponseHeader.builder()
					.status(ResultStatusCode.ERROR.getCode())
					.resultCode(responseCode)
					.messageCode(messageKey)
					.resultMessage(resultMessage)
					.build(), null);

			try (Writer writer= response.getWriter()){
				writer.write(DaraclUtils.objectToJsonString(result));
			} catch (IOException e) {
				logger.error("exceptionRequestHandle Cause :" + e.getMessage() ,e);
			}
		}else{
			// 화면 메시지의 코드는 handler 가 넘긴 코드(없으면 SUCCESS)를 쓴다(기존 동작 유지)
			CodeEnumValue pageCode = resultCode == null ? ResultStatusCode.SUCCESS : resultCode;
			request.setAttribute("errorMessage", localizedMessage(request, ex, messageKey(ex, pageName), pageCode));

			// 오류 페이지 처리 중 다시 예외가 나면(예: 오류 뷰 없음) 재귀 forward 를 막고 상태 코드만 보낸다.
			if(request.getAttribute(ERROR_FORWARD_ATTR) != null) {
				try {
					if(!response.isCommitted()) {
						response.sendError("error404".equals(pageName) ? HttpStatus.NOT_FOUND.value() : HttpStatus.INTERNAL_SERVER_ERROR.value());
					}
				} catch (IOException e1) {
					logger.error("exceptionRequestHandle Cause :" + e1.getMessage() ,e1);
				}
				return;
			}
			request.setAttribute(ERROR_FORWARD_ATTR, pageName);

			try {
				RequestDispatcher dispatcher = request.getRequestDispatcher("/error/"+pageName);
				dispatcher.forward(request, response);
			} catch (ServletException | IOException e1) {
				logger.error("exceptionRequestHandle Cause :" + e1.getMessage() ,e1);
			}
		}
	}

	/** 오류 화면 이름 → 화면 메시지 키(nl/messages 의 error.*, 기존 오류 화면과 같은 문구) */
	private static final java.util.Map<String, String> PAGE_MESSAGE_KEYS = java.util.Map.ofEntries(
			java.util.Map.entry("connError", "error.connection.error"),
			java.util.Map.entry("connCreateError", "error.connection.create.error"),
			java.util.Map.entry("databaseNotFoundException", "error.invalid.database"),
			java.util.Map.entry("invalidDatabase", "error.invalid.database"),
			java.util.Map.entry("error403", "error.403"),
			java.util.Map.entry("error404", "error.404"),
			java.util.Map.entry("blockingDatabase", "error.blocking.database"),
			java.util.Map.entry("blockingUser", "error.blocking.user"),
			java.util.Map.entry("dataDownloadError", "error.data.download.error"),
			java.util.Map.entry("boardError", "error.boardError"));

	/** 예외가 정한 메시지 키(VarsqlRuntimeException.withMessage) → 오류 화면의 키 → error.default */
	static String messageKey(Exception ex, String pageName) {
		if(ex instanceof VarsqlRuntimeException vre && vre.getMessageKey() != null) {
			return vre.getMessageKey();
		}
		return PAGE_MESSAGE_KEYS.getOrDefault(pageName, "error.default");
	}

	/**
	 * 요청 언어의 오류 문구. 예외 메시지(SQL, 클래스 이름)는 사용자에게 보이지 않고, 관리자에게만 다음 줄에 덧붙인다(기존과 같음).
	 */
	private static String localizedMessage(HttpServletRequest request, Exception ex, String messageKey, CodeEnumValue code) {
		Object[] args = ex instanceof VarsqlRuntimeException vre && messageKey.equals(vre.getMessageKey()) ? vre.getMessageArgs() : new Object[] {code == null ? "" : code.getCode()};
		String message = ServerMessages.get(request, messageKey, args);
		if(message == null) {
			message = String.valueOf(code);
		}
		if(SecurityUtil.isAdmin()) {
			message += "\n" + code + " :: " + ex.getClass().getName() + (ex.getMessage() == null ? "" : " " + ex.getMessage());
		}
		return message;
	}

	 private HttpStatus getStatus(HttpServletRequest request) {
	        Integer statusCode = (Integer) request.getAttribute("jakarta.servlet.error.status_code");
	        if (statusCode == null) {
	            return HttpStatus.INTERNAL_SERVER_ERROR;
	        }
	        return HttpStatus.valueOf(statusCode);
	    }
}
