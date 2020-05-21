package com.varsql.web.app.database.service;
import java.io.IOException;
import java.io.OutputStream;
import java.sql.CallableStatement;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.apache.commons.io.IOUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.type.ResultType;
import com.varsql.core.common.util.DataExportUtil;
import com.varsql.core.common.util.SecurityUtil;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.builder.VarsqlStatementType;
import com.varsql.core.sql.format.VarsqlFormatterUtil;
import com.varsql.core.sql.mapping.ParameterMapping;
import com.varsql.core.sql.util.SqlParamUtils;
import com.varsql.core.sql.util.SqlUtils;
import com.varsql.web.app.database.beans.SqlGridDownloadInfo;
import com.varsql.web.app.database.beans.SqlLogInfo;
import com.varsql.web.app.database.beans.SqlParamInfo;
import com.varsql.web.app.database.beans.SqlUserHistoryInfo;
import com.varsql.web.app.database.dao.SQLDAO;
import com.varsql.web.common.beans.DataCommonVO;
import com.varsql.web.constants.SqlDataConstants;
import com.varsql.web.exception.VarsqlResultConvertException;
import com.varsql.web.util.SqlResultUtils;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ParamMap;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.utils.DateUtils;
import com.vartech.common.utils.StringUtil;
import com.vartech.common.utils.StringUtil.EscapeType;
import com.vartech.common.utils.VartechUtils;

/**
 *
 * @FileName  : SQLServiceImpl.java
 * @Date      : 2014. 8. 18.
 * @작성자      : ytkim
 * @변경이력 :
 * @프로그램 설명 :
 */
@Service
public class SQLFileServiceImpl{
	private static final Logger logger = LoggerFactory.getLogger(SQLFileServiceImpl.class);

	@Autowired
	private SQLDAO sqlDAO ;

	/**
	 * 쿼리 저장.
	 * @param sqlParamInfo
	 */
	@Transactional(rollbackFor=Exception.class)
	public ResponseResult saveQuery(SqlParamInfo sqlParamInfo) {
		ResponseResult result = new ResponseResult();

		if("".equals(sqlParamInfo.getSqlId())){
			sqlDAO.updateSqlFileTabDisable(sqlParamInfo);   // 이전 활성 view mode  N으로 변경.
			sqlParamInfo.setSqlId(VarsqlUtils.generateUUID());
		    sqlDAO.saveQueryInfo(sqlParamInfo);
		}else{
			String mode = String.valueOf(sqlParamInfo.getCustom().get("mode"));

			if("addTab".equals(mode)){
				sqlDAO.updateSqlFileTabDisable(sqlParamInfo);
				sqlDAO.insertSqlFileTabInfo(sqlParamInfo); // 이전 활성 view mode  N으로 변경.
			}else if("delTab".equals(mode)){
				deleteSqlFileTabInfo(sqlParamInfo);
			}else if("viewTab".equals(mode)){
				sqlDAO.updateSqlFileTabDisable(sqlParamInfo);
				sqlDAO.updateSqlFileTabEnable(sqlParamInfo);
			}else{
				sqlDAO.updateQueryInfo(sqlParamInfo);

				if("query_del".equals(mode)){
					deleteSqlFileTabInfo(sqlParamInfo);
				}
			}
		}

		result.setItemOne(sqlParamInfo);

		return result;
	}

	private void deleteSqlFileTabInfo(SqlParamInfo sqlParamInfo) {
		try{
			int tabLen = -1;
			try{
				tabLen = Integer.parseInt(String.valueOf(sqlParamInfo.getCustom().get("len")));
			}catch(Exception e){
				tabLen = -1;
			}

			if(tabLen ==0){
				sqlDAO.deleteAllSqlFileTabInfo(sqlParamInfo);
			}else{
				sqlDAO.deleteSqlFileTabInfo(sqlParamInfo);
			}
		}catch(Exception e){
			throw e;
		}

	}

	/**
	 *
	 * @Method Name  : saveAllQuery
	 * @Method 설명 : sql 파일 모두저장.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 26.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult saveAllQuery(SqlParamInfo sqlParamInfo) {
		ResponseResult result = new ResponseResult();
		Map<String,Object> customParam = (Map<String,Object>)sqlParamInfo.getCustom();

		String sqlIdStr = String.valueOf(customParam.get("sqlIdArr"));

		String[] sqlIdArr= sqlIdStr.split(";");
		Map<String , Integer> reval = new HashMap<String , Integer>();
		for (int i = 0; i < sqlIdArr.length; i++) {
			String sqlId = sqlIdArr[i];

			sqlParamInfo.setSqlId(sqlId);
			sqlParamInfo.setSqlParam(String.valueOf(customParam.get(sqlId+"_param")));
			sqlParamInfo.setSql(String.valueOf(customParam.get(sqlId)));

			reval.put(sqlId, sqlDAO.updateQueryInfo(sqlParamInfo));
		}

		result.setItemOne(reval);

		return result;
	}

	/**
	 * 사용자 sql 목록 보기.
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult selectSqlFileList(SqlParamInfo sqlParamInfo) {
		ResponseResult result = new ResponseResult();
		result.setItemList(sqlDAO.selectSqlFileList(sqlParamInfo));
		return result;
	}

	/**
	 * sql 저장 정보 삭제 .
	 * @param sqlParamInfo
	 * @return
	 */
	@Transactional(rollbackFor=Throwable.class)
	public ResponseResult deleteSqlSaveInfo(SqlParamInfo sqlParamInfo) {

		ResponseResult result = new ResponseResult();
		result.setItemOne( sqlDAO.deleteSqlSaveInfo(sqlParamInfo));
		deleteSqlFileTabInfo(sqlParamInfo);
		return result;
	}

	/**
	 *
	 * @Method Name  : selectSqlFileTabList
	 * @Method 설명 : sql file tab list
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 7.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult selectSqlFileTabList(SqlParamInfo sqlParamInfo) {
		ResponseResult result = new ResponseResult();
		result.setItemList(sqlDAO.selectSqlFileTabList(sqlParamInfo));
		return result;
	}

	/**
	 *
	 * @Method Name  : sqlFileDetailInfo
	 * @Method 설명 : sql file 상세보기.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 26.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult sqlFileDetailInfo(SqlParamInfo sqlParamInfo) {
		ResponseResult result = new ResponseResult();
		result.setItemOne(sqlDAO.selectSqlFileDetailInfo(sqlParamInfo));
		return result;
	}
}