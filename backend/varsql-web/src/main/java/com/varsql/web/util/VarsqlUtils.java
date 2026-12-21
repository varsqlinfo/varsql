package com.varsql.web.util;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.UnsupportedEncodingException;
import java.lang.reflect.InvocationTargetException;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;

import org.apache.commons.beanutils.PropertyUtils;
import org.springframework.beans.BeanUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.util.FieldUtils;
import org.springframework.util.ClassUtils;
import org.springframework.validation.BindingResult;
import org.springframework.validation.FieldError;
import org.springframework.validation.ObjectError;
import org.springframework.web.servlet.LocaleResolver;
import org.springframework.web.servlet.i18n.SessionLocaleResolver;
import org.springframework.web.servlet.support.RequestContextUtils;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.constants.HttpSessionConstants;
import com.varsql.web.model.mapper.GenericMapper;
import com.daracl.common.app.beans.DataMap;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.constants.CodeEnumValue;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.HttpUtils;
import com.daracl.common.utils.PagingUtil;
import com.daracl.common.utils.DaraclUtils;

public final class VarsqlUtils {

	private VarsqlUtils() {}

	/** REST API 경로 prefix (React 화면이 호출) */
	public static final String API_PATH_PREFIX = "/api/";

	/**
	 * JSON 으로 응답할 요청인지 여부. 기존 ajax(X-Requested-With) 요청과 REST API(/api/**) 요청을 같이 본다.
	 * 예외 처리, 인증 실패, 권한 없음 응답이 이 값으로 JSON / 화면을 나눈다.
	 */
	public static boolean isAjaxRequest(HttpServletRequest request){
		return "XMLHttpRequest".equals(request.getHeader("X-Requested-With")) || isApiRequest(request);
	}

	/** REST API(/api/**) 요청 여부. context path 를 뺀 경로로 판단한다 */
	public static boolean isApiRequest(HttpServletRequest request){
		String uri = request.getRequestURI();
		String contextPath = request.getContextPath();
		if(uri == null) return false;
		if(contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
			uri = uri.substring(contextPath.length());
		}
		return uri.startsWith(API_PATH_PREFIX);
	}

	/**
	 *
	 * @Method Name  : setResponseDownAttr
	 * @Method 설명 : 파일 다운로드  송성 처리.
	 * @작성자   : ytkim
	 * @작성일   : 2017. 11. 23.
	 * @변경이력  :
	 * @param res
	 * @param fileName
	 */
	
	public static void setResponseDownAttr(HttpServletResponse res, String fileName) throws UnsupportedEncodingException {
		setResponseDownAttr(res, null, fileName);
	}

	public static void setResponseDownAttr(HttpServletResponse res, HttpServletRequest req, String fileName)  throws UnsupportedEncodingException {
		res.setContentType("application/octet-stream");

		if (req != null) {
			fileName = FileServiceUtils.getDownloadFileName(req, fileName);
		}
		res.setHeader("Content-Disposition", String.format("attachment; filename=\"%s\";", fileName));
		res.setCharacterEncoding(VarsqlConstants.CHAR_SET);
		res.setHeader("Content-Transfer-Encoding", "binary;");
		res.setHeader("Pragma", "no-cache;");
		res.setHeader("Expires", "-1;");
	}

	/**
	 *
	 * @Method Name  : textDownload
	 * @Method 설명 : 텍스트 다운로드.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 8. 24.
	 * @변경이력  :
	 * @param output
	 * @param cont
	 * @throws IOException
	 */
	public static void textDownload(OutputStream output, String cont) throws IOException{
		try (BufferedWriter out = new BufferedWriter(new OutputStreamWriter (output,VarsqlConstants.CHAR_SET))){
			out.write(cont);
			out.newLine();
			out.close();
		}
	}

	public static String getVonnid (HttpServletRequest req) {
		return (String)req.getAttribute(HttpParamConstants.VCONNID);
	}

	public static String getClientIp(HttpServletRequest request) {
        String ip = request.getHeader("X-Forwarded-For");
        if (ip == null || ip.length() == 0 || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("Proxy-Client-IP");
        }
        if (ip == null || ip.length() == 0 || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("WL-Proxy-Client-IP");
        }
        if (ip == null || ip.length() == 0 || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("HTTP_CLIENT_IP");
        }
        if (ip == null || ip.length() == 0 || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getHeader("HTTP_X_FORWARDED_FOR");
        }
        if (ip == null || ip.length() == 0 || "unknown".equalsIgnoreCase(ip)) {
            ip = request.getRemoteAddr();
        }
        return ip;
    }

	public static boolean isRuntimeLocal() {
		return "local".equals(VarsqlConstants.RUNTIME);
	}

	/**
	 *
	 * @Method Name  : getIncludeDefaultParam
	 * @Method 설명  : 기본 파리미터 포함.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 9.
	 * @변경이력  :
	 * @param req
	 * @return
	 */
	public static DataMap getIncludeDefaultParam(HttpServletRequest req) {
		DataMap parameter = HttpUtils.getServletRequestParam(req);
		return setDefaultParam(parameter);
	}

	/**
	 *
	 * @Method Name  : setDefaultParam
	 * @Method 설명 : 기본정보 셋팅.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 20.
	 * @변경이력  :
	 * @param paramInfo
	 * @return
	 */
	public static DataMap setDefaultParam(DataMap paramInfo) {
		// dp  = default parameter;
		paramInfo.put("dp_viewId", SecurityUtil.userViewId());
		return paramInfo;
	}

	/**
	 * @method  : convertSearchInfoToPage
	 * @desc : searchparameter 를 페이지 정보로  변환.
	 * @author   : ytkim
	 * @date   : 2020. 4. 14.
	 * @param searchInfo
	 * @return
	 */
	public static Pageable convertSearchInfoToPage(SearchParameter searchInfo) {
		return convertSearchInfoToPage(searchInfo, "regDt");
	}

	/** SearchParameter.page 는 1부터, Spring Data PageRequest 는 0부터 시작한다 */
	public static Pageable convertSearchInfoToPage(SearchParameter searchInfo, Sort sort) {
		return PageRequest.of(searchInfo.getPage() -1, searchInfo.getPageSize(), sort);
	}

	public static Pageable convertSearchInfoToPage(SearchParameter searchInfo, String ... sort) {
		return PageRequest.of(searchInfo.getPage() -1, searchInfo.getPageSize(), searchInfo.isSortAscFlag() ? Sort.Direction.ASC : Sort.Direction.DESC, sort);
	}

	/** 페이지 조회 결과로 목록 + 페이징 응답(body.list, body.pagination)을 만든다 */
	public static <T> ResponseResult<ListResponse<T>> getResponseResult(Page<T> result, SearchParameter searchParameter) {
		return ResponseResult.list(result.getContent(), PagingUtil.getPageObject(result.getTotalElements(), searchParameter));
	}

	/** 목록과 전체 건수로 목록 + 페이징 응답(body.list, body.pagination)을 만든다 */
	public static <T> ResponseResult<ListResponse<T>> getResponseResult(List<T> result, long totalCount , SearchParameter searchParameter) {
		return ResponseResult.list(result, PagingUtil.getPageObject(totalCount, searchParameter));
	}

	/**
	 * @method  : getResponseResultItemOne
	 * @desc : item 1개 return(body.item)
	 * @author   : ytkim
	 * @date   : 2020. 4. 20.
	 * @param obj
	 * @return
	 */
	public static <T> ResponseResult<ItemResponse<T>> getResponseResultItemOne(T obj) {
		return ResponseResult.item(obj);
	}

	/** 페이징 없는 목록 응답(body.list) */
	public static <T> ResponseResult<ListResponse<T>> getResponseResultItemList(List<T> list) {
		return ResponseResult.list(list);
	}

	/**
	 * 실패(또는 SUCCESS 가 아닌) 응답. header.status 는 기본값(200)으로 두고 결과는 resultCode 로 구분한다(varhub AppUtils 와 동일).
	 * messageCode 가 nl/messages 에 있으면 resultMessage 는 요청 언어의 그 문구다(없으면 넘긴 resultMessage).
	 *
	 * @param resultCode    결과 코드
	 * @param messageCode   다국어 메시지 코드(없으면 null)
	 * @param resultMessage 메시지(없으면 null)
	 */
	public static <T> ResponseResult<T> failResult(CodeEnumValue resultCode, String messageCode, String resultMessage) {
		return failResult(resultCode, messageCode, resultMessage, null);
	}

	/** {@link #failResult(CodeEnumValue, String, String)} + body */
	public static <T> ResponseResult<T> failResult(CodeEnumValue resultCode, String messageCode, String resultMessage, T body) {
		String localized = messageCode == null ? null : ServerMessages.get(messageCode);
		return ResponseResult.of(ResponseHeader.builder()
				.resultCode(resultCode)
				.messageCode(messageCode)
				.resultMessage(localized != null ? localized : resultMessage)
				.build(), body);
	}

	/** 결과 코드만 있는 실패 응답 */
	public static <T> ResponseResult<T> failResult(CodeEnumValue resultCode) {
		return failResult(resultCode, null, null, null);
	}

	/** NOT_FOUND 응답(header.messageCode) */
	public static <T> ResponseResult<T> notFoundResult(String messageCode) {
		return failResult(ResultStatusCode.NOT_FOUND, messageCode, null);
	}

	/**
	 * filter / handler 처럼 MVC 밖에서 ResponseResult 를 JSON 으로 쓴다. http status 는 200 으로 두고
	 * 결과는 header.resultCode 로 구분한다.
	 */
	public static void writeJson(HttpServletResponse response, ResponseResult<?> result) throws IOException {
		writeJson(response, result, HttpServletResponse.SC_OK);
	}

	/** {@link #writeJson(HttpServletResponse, ResponseResult)} + http status 지정(예: 로그인 실패 401) */
	public static void writeJson(HttpServletResponse response, ResponseResult<?> result, int httpStatus) throws IOException {
		response.setStatus(httpStatus);
		response.setContentType(VarsqlConstants.JSON_CONTENT_TYPE);
		response.getWriter().write(DaraclUtils.objectToJsonString(result));
	}

	/**
	 * @method  : mapToJsonObjectString
	 * @desc : key  & json vlaue ->  json object string
	 * @author   : ytkim
	 * @date   : 2020. 4. 17.
	 * @param result
	 * @return
	 */
	public static String mapToJsonObjectString(Map<String,String>  info) {

		StringBuffer returnVal = new StringBuffer();
		boolean firstFlag = true;
		returnVal.append("{");

		for( Map.Entry<String, String> item : info.entrySet() ){
			String key = item.getKey();
			String prefVal = item.getValue();

			returnVal.append(firstFlag?"" : ",").append("\"").append(key).append("\":").append(prefVal);

			firstFlag = false;
        }

		returnVal.append("}");

		return returnVal.toString();
	}

	/**
	 * 검증 실패 응답. header.resultCode 는 DATA_NOT_VALID, header.messageCode 는 검증 메시지 코드,
	 * body.item 은 실패한 field 이름(field 오류가 없으면 오류 code)이다.
	 */
	public static ResponseResult<ItemResponse<String>> getResponseResultValidItem(BindingResult result) {
		List<FieldError> fieldErrors = result.getFieldErrors();

		String errorMessage;
		String messageCode;
		String item;
		if(fieldErrors.size() >0) {
			FieldError errorInfo = fieldErrors.get(0);
			errorMessage= errorMessage(errorInfo);
			messageCode = errorInfo.getDefaultMessage();
			item = errorInfo.getField();
		}else {
			List<ObjectError> allErrors = result.getAllErrors();
			ObjectError errorInfo = allErrors.size() >0 ? allErrors.get(0) : result.getGlobalError();
			item = errorInfo.getCode();
			messageCode = errorInfo.getDefaultMessage();
			errorMessage= String.format("code : %s, message : %s", errorInfo.getCode() , errorInfo.getDefaultMessage());
		}

		return failResult(ResultStatusCode.DATA_NOT_VALID, messageCode, errorMessage, ItemResponse.of(item));
	}

	/** 페이지 조회 결과를 mapper(엔티티 -> DTO)로 바꿔 목록 + 페이징 응답을 만든다 */
	@SuppressWarnings({ "unchecked", "rawtypes" })
	public static ResponseResult<ListResponse<Object>> getResponseResult(Page<?> result, SearchParameter searchParameter, GenericMapper instance) {
		List<Object> list = result.stream().map(item -> instance.toDto(item)).collect(Collectors.toList());
		return ResponseResult.list(list, PagingUtil.getPageObject(result.getTotalElements(), searchParameter));
	}

	/** 목록을 mapper(엔티티 -> DTO)로 바꿔 페이징 없는 목록 응답을 만든다 */
	@SuppressWarnings({ "unchecked", "rawtypes" })
	public static ResponseResult<ListResponse<Object>> getResponseResult(List<?> result, GenericMapper instance) {
		List<Object> list = result.stream().map(item -> instance.toDto(item)).collect(Collectors.toList());
		return ResponseResult.list(list);
	}
	
	/**
	 * 언어 변경. 
	 * 
	 * @param request HttpServletRequest
	 * @param response HttpServletResponse
	 * @param changeLocale 변경할 locale
	 */
	public static void changeLocale(HttpServletRequest request, HttpServletResponse response, Locale changeLocale) {
		LocaleResolver localeResolver = RequestContextUtils.getLocaleResolver(request);
		
		request.getSession().setAttribute(HttpSessionConstants.USER_LOCALE, LocaleConstants.localeToLocaleCode(changeLocale));
		
		if(localeResolver != null) {
			localeResolver.setLocale(request, response, changeLocale);
		}else {
			request.getSession().setAttribute(SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME, changeLocale);
		}
	}
	
	/**
	 * 현재 다국어 locale
	 *  
	 * @param request HttpServletRequest
	 * @return locale 	app locale 정보
	 */
	public static Locale getAppLocale(HttpServletRequest request) {
		LocaleResolver localeResolver = RequestContextUtils.getLocaleResolver(request);
		
		if(localeResolver != null) {
			return localeResolver.resolveLocale(request);
		}else {
			Object locale = request.getSession().getAttribute(SessionLocaleResolver.LOCALE_SESSION_ATTRIBUTE_NAME); 
			if(locale instanceof Locale) {
				return (Locale)locale;
			}
			
			return null;
		}
	}
	
	public static List<FieldError> validationCheck(Object value, String... propertyNames) throws IllegalAccessException, InvocationTargetException, NoSuchMethodException {
		List<FieldError> result = new LinkedList<>();
		
		if(propertyNames.length > 0) {
			for (String propertyName : propertyNames) {
				validationCheck(PropertyUtils.getProperty(value, propertyName), result);
			}
		}else {
			validationCheck(value, result);
		}
		
	    return result; 
	}
	
	/**
	 * validation check
	 * @param value
	 * @param result
	 * @return
	 */
	private static List<FieldError> validationCheck(Object value, List<FieldError> result){
		ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
	    Validator validator = factory.getValidator();
	    Set<ConstraintViolation<Object>> violations = validator.validate(value);
	    if (!violations.isEmpty()) {
	    	Iterator<ConstraintViolation<Object>> iter = violations.iterator();
	    	while(iter.hasNext()) {
	    		ConstraintViolation errorInfo = iter.next();
	    		String propertyPath = errorInfo.getPropertyPath().toString();
	    		result.add(new FieldError(value.getClass().getName(), propertyPath, errorInfo.getInvalidValue(), false,null, null, errorInfo.getMessage()));
	    	}
	    }
	    
	    return result; 
	}

	public static String errorMessage(FieldError errorInfo) {
		return String.format("field : %s\nmessage : %s\nvalue : %s", errorInfo.getField(), errorInfo.getDefaultMessage() , errorInfo.getRejectedValue());
	}
}