package com.varsql.core.sql.util;

import java.sql.CallableStatement;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.mapping.ParameterMapping;
import com.varsql.core.sql.mapping.ParameterMode;
import com.varsql.core.sql.type.SQLDataType;

public final class SQLParamUtils {
	private SQLParamUtils() {}


	/** 바인딩 값. DynamicSqlUtil 이 확정한 값(foreach 항목 포함)이 있으면 그 값, 없으면 요청 파라미터에서 property 로 찾는다 */
	private static Object parameterValue(ParameterMapping param, Map reqParam) {
		if(param.isValueBound()) {
			return param.getValue();
		}
		return reqParam == null ? null : reqParam.get(param.getProperty());
	}
	
	/**
	 * sql parameter 얻기
	 * 
	 * @param tmpSqlSource
	 * @return
	 */
	public static List<Object> getSqlParameter(SqlSource tmpSqlSource) {
		List<ParameterMapping> paramList= tmpSqlSource.getParamList();
		
		List<Object> sqlParam = new LinkedList<>();
		if(paramList != null){
			Map orginParamMap = tmpSqlSource.getOrginSqlParam();

			for(int i =0 ;i < paramList.size() ;i++){
				ParameterMapping param = paramList.get(i);
				Object objVal = parameterValue(param, orginParamMap);

				sqlParam.add(objVal);
			}
		}
		
		return sqlParam; 
	}

	public static void setSqlParameter(PreparedStatement pstmt, SqlSource tmpSqlSource) throws SQLException {
		List<ParameterMapping> paramList= tmpSqlSource.getParamList();

		if(paramList != null){
			Map orginParamMap = tmpSqlSource.getOrginSqlParam();

			for(int i =1 ;i <= paramList.size() ;i++){
				ParameterMapping param = paramList.get(i-1);
				Object objVal = parameterValue(param, orginParamMap);

				if(param.getDataType()==null) {
					pstmt.setObject(i, objVal);
				}else {
					param.getDataType().setParameter(pstmt, i, objVal, param.getProperty());
				}
			}
		}
	}

	public static void setCallableParameter(CallableStatement stmt, SqlSource tmpSqlSource) throws SQLException {
		List<ParameterMapping> paramList= tmpSqlSource.getParamList();

		if(paramList != null){
			Map orginParamMap = tmpSqlSource.getOrginSqlParam();

			for(int i =1 ;i <= paramList.size() ;i++){
				ParameterMapping param = paramList.get(i-1);
				Object objVal = parameterValue(param, orginParamMap);

				if(param.getMode()== ParameterMode.OUT || param.getMode() == ParameterMode.INOUT) {
					if(param.getDataType() == null) {
						SQLDataType.OBJECT.setOutParameter(stmt, i);
					}else {
						param.getDataType().setOutParameter(stmt, i);
					}
				}else {
					if(param.getDataType()==null) {
						stmt.setObject(i, objVal);
					}else {
						param.getDataType().setParameter(stmt, i, objVal, param.getProperty());
					}
				}
			}
		}
	}
}
