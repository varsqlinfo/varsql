package com.varsql.web.common.interceptor;

import java.io.IOException;
import java.util.Map;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.exception.DatabaseInvalidException;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.utils.StringUtils;

/**
 *
 * @FileName  : DatabaseAuthInterceptor.java
 * @프로그램 설명 : database check 인터 셉터.
 * @Date      : 2015. 6. 22.
 * @작성자      : ytkim
 * @변경이력 :
 */
public class DatabaseAuthInterceptor implements HandlerInterceptor {

	/**
	 * conuid 조회. REST API(/api/databases/{conuid}/...)는 경로 변수, 기존 요청은 conuid 파라미터를 쓴다.
	 * DTO 바인딩은 같은 이름의 요청 파라미터를 경로 변수보다 우선하므로, 둘이 다르면 검사한 값과 실제 쓰는 값이 달라지지 않게 잘못된 요청으로 본다.
	 */
	private String resolveConuid(HttpServletRequest req) {
		String paramConuid = req.getParameter(HttpParamConstants.CONN_UUID);

		Object uriVars = req.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
		if(uriVars instanceof Map<?, ?> uriVarMap && uriVarMap.get(HttpParamConstants.CONN_UUID) != null) {
			String pathConuid = String.valueOf(uriVarMap.get(HttpParamConstants.CONN_UUID));

			if(paramConuid != null && !paramConuid.equals(pathConuid)) {
				throw new DatabaseInvalidException(String.format("Database invalid request conuid mismatch userViewId : %s , path : %s , param : %s", SecurityUtil.userViewId(), pathConuid, paramConuid));
			}
			return pathConuid;
		}

		return paramConuid;
	}

	@Override
	public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler)
			throws ServletException, IOException {
		String conuid = resolveConuid(req);

		if (!authCheck(req, conuid)) {
			if(StringUtils.isBlank(conuid) && VarsqlUtils.isRuntimeLocal() && SecurityUtil.isAdmin()) {
				return true;
			}

			throw new DatabaseInvalidException(String.format("Database invalid request userViewId : %s , conuid : %s", SecurityUtil.userViewId() , conuid));
		}

		return true;
	}

	/**
	 *
	 * @Method Name  : authCheck
	 * @Method 설명 : database 관련 권한 체크.
	 * @작성일   : 2015. 6. 22.
	 * @작성자   : ytkim
	 * @변경이력  :
	 * 			/database/base 밑이면 conuid만 체크
	 * 			각 데이터베이스 벤더의 data를 콜하는 경우면 database type까지 체크.
	 * @param req
	 * @param connid
	 * @return
	 */
	private boolean authCheck(HttpServletRequest req, String conuid) {
		Map<String, DatabaseInfo> dataBaseInfo = SecurityUtil.loginInfo(req).getDatabaseInfo();

		if(!dataBaseInfo.containsKey(conuid)){
			return false;
		}

		req.setAttribute(HttpParamConstants.CONN_UUID, conuid);
		req.setAttribute(HttpParamConstants.DB_TYPE, dataBaseInfo.get(conuid).getType());
		req.setAttribute(HttpParamConstants.VCONNID, dataBaseInfo.get(conuid).getVconnid());
		//req.setAttribute(HttpParamConstants.DB_SCHEMA, ConnectionInfoManager.getInstance().getConnectionInfo(dataBaseInfo.get(conuid).getVconnid()).getSchema());
		return true;
	}
}
