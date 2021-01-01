package com.varsql.web.app.database.service;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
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
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.SqlDataConstants;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.util.DataExportUtil;
import com.varsql.core.common.util.SecurityUtil;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.data.writer.SQLWriter;
import com.varsql.core.db.DBType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.exception.ResultSetConvertException;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.builder.VarsqlCommandType;
import com.varsql.core.sql.builder.VarsqlStatementType;
import com.varsql.core.sql.executor.SQLExecuteResult;
import com.varsql.core.sql.executor.SQLExecutor;
import com.varsql.core.sql.executor.SelectExecutor;
import com.varsql.core.sql.executor.handler.AbstractSQLExecutorHandler;
import com.varsql.core.sql.executor.handler.SQLHandlerParameter;
import com.varsql.core.sql.format.VarsqlFormatterUtil;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLParamUtils;
import com.varsql.core.sql.util.SQLResultSetUtils;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.sql.SqlExecuteDTO;
import com.varsql.web.dto.sql.SqlGridDownloadInfo;
import com.varsql.web.dto.sql.SqlLogInfoDTO;
import com.varsql.web.exception.DataDownloadException;
import com.varsql.web.model.entity.sql.SqlHistoryEntity;
import com.varsql.web.model.entity.sql.SqlStatisticsEntity;
import com.varsql.web.repository.sql.SqlHistoryEntityRepository;
import com.varsql.web.repository.sql.SqlStatisticsEntityRepository;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ParamMap;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.io.writer.AbstractWriter;
import com.vartech.common.io.writer.CSVWriter;
import com.vartech.common.io.writer.ExcelWriter;
import com.vartech.common.io.writer.JSONWriter;
import com.vartech.common.io.writer.XMLWriter;
import com.vartech.common.utils.DateUtils;
import com.vartech.common.utils.FileUtils;
import com.vartech.common.utils.IOUtils;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.utils.StringUtils.EscapeType;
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
public class SQLServiceImpl{
	private final Logger logger = LoggerFactory.getLogger(SQLServiceImpl.class);

	@Autowired
	private SqlHistoryEntityRepository sqlHistoryEntityRepository;

	@Autowired
	private SqlStatisticsEntityRepository sqlStatisticsEntityRepository;

	/**
	 *
	 * @Method Name  : sqlFormat
	 * @Method 설명 : sql 포멧 맞추기
	 * @작성자   : ytkim
	 * @작성일   : 2015. 4. 6.
	 * @변경이력  :
	 * @param sqlExecuteInfo
	 * @return
	 * @throws Exception
	 */
	public ResponseResult sqlFormat(SqlExecuteDTO sqlExecuteInfo) throws Exception {
		ResponseResult result =new ResponseResult();

		DBType dbType = DBType.getDBType(sqlExecuteInfo.getDbType());

		if("varsql".equals(sqlExecuteInfo.getCustom().get("formatType"))){
			result.setItemOne(VarsqlFormatterUtil.format(sqlExecuteInfo.getSql(),dbType , VarsqlFormatterUtil.FORMAT_TYPE.VARSQL));
		}else{
			result.setItemOne(VarsqlFormatterUtil.format(sqlExecuteInfo.getSql(),dbType ));
		}

		return result;

	}

	/**
	 *
	 * @Method Name  : sqlData
	 * @Method 설명 : 쿼리 데이타 보기.
	 * @작성자   : ytkim
	 * @작성일   : 2015. 4. 9.
	 * @변경이력  :
	 * @param sqlExecuteInfo
	 * @param req
	 * @return
	 * @throws Exception
	 */
	public ResponseResult sqlData(SqlExecuteDTO sqlExecuteInfo, HttpServletRequest req) throws Exception {

		Map sqlParamMap = VartechUtils.jsonStringToObject(sqlExecuteInfo.getSqlParam(), HashMap.class);

		DatabaseInfo dbinfo = SecurityUtil.userDBInfo(sqlExecuteInfo.getConuid());

		ResponseResult parseInfo=SqlSourceBuilder.parseResponseResult(sqlExecuteInfo.getSql(), sqlParamMap, DBType.getDBType(sqlExecuteInfo.getDbType()));

		List<SqlSource> sqlList = parseInfo.getItems();

		int limit = sqlExecuteInfo.getLimit();

		if(!SecurityUtil.isAdmin()) {
			sqlExecuteInfo.setLimit(limit > dbinfo.getMaxSelectCount() ? dbinfo.getMaxSelectCount() : limit);
		}

		ArrayList<SqlSourceResultVO> reLst = new ArrayList<SqlSourceResultVO>();

		ResponseResult result = new ResponseResult();

		Connection conn = null;
		SqlSourceResultVO ssrv =null;

		long stddt = System.currentTimeMillis();
		String[] mmddHH = DateUtils.dateformat("MM-dd-HH", stddt).split("-");

		SqlLogInfoDTO sqlLogInfo= new SqlLogInfoDTO();
		sqlLogInfo.setVconnid(sqlExecuteInfo.getVconnid());
		sqlLogInfo.setViewid(sqlExecuteInfo.getViewid());
		sqlLogInfo.setStartTime(stddt);

		sqlLogInfo.setSMm(Integer.valueOf(mmddHH[0]));
		sqlLogInfo.setSDd(Integer.valueOf(mmddHH[1]));
		sqlLogInfo.setSHh(Integer.valueOf(mmddHH[2]));

		sqlLogInfo.setUsrIp(VarsqlUtils.getClientIp(req));

		SqlSource tmpSqlSource =null;
		int sqldx =0,sqlSize = sqlList.size();

		String errorMsg = "";
		try {
			conn = ConnectionFactory.getInstance().getConnection(sqlExecuteInfo.getVconnid());
			conn.setAutoCommit(false);

			List<SqlStatisticsEntity> allSqlStatistics = new LinkedList<SqlStatisticsEntity>();
			for (sqldx =0;sqldx <sqlSize; sqldx++) {
				tmpSqlSource = sqlList.get(sqldx);

				ssrv = new SqlSourceResultVO();
				reLst.add(ssrv);
				tmpSqlSource.setResult(ssrv);
				ssrv.setStarttime(System.currentTimeMillis());

				getRequestSqlData(sqlExecuteInfo, conn, tmpSqlSource, dbinfo, true);

				ssrv.setEndtime(System.currentTimeMillis());
				ssrv.setDelay((ssrv.getEndtime()- ssrv.getStarttime())/1000);
				ssrv.setResultMessage((ssrv.getDelay())+" SECOND : "+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));

				sqlLogInfo.setStartTime(ssrv.getStarttime());
				sqlLogInfo.setCommandType(tmpSqlSource.getCommandType());
				sqlLogInfo.setEndTime(ssrv.getEndtime());

				allSqlStatistics.add(SqlStatisticsEntity.builder()
					.vconnid(sqlLogInfo.getVconnid())
					.viewid(sqlLogInfo.getViewid())
					.startTime(VarsqlUtils.getLocalDateTime(sqlLogInfo.getStartTime()))
					.endTime(VarsqlUtils.getLocalDateTime(sqlLogInfo.getEndTime()))
					.delayTime(sqlLogInfo.getDelayTime())
					.sMm(sqlLogInfo.getSMm())
					.sDd(sqlLogInfo.getSDd())
					.sHh(sqlLogInfo.getSHh())
					.resultCount(sqlLogInfo.getResultCount())
					.commandType(sqlLogInfo.getCommandType())
					.build());

				if(SqlDataConstants.VIEWTYPE.GRID.val().equals(ssrv.getViewType())) {
					break;
				}
			}

			sqlLogInsert(allSqlStatistics);

			result.setItemList(reLst);
			conn.commit();
		} catch (Throwable e ) {
			if(conn != null) conn.rollback();

			errorMsg = e.getMessage();

			if(e instanceof ResultSetConvertException){
				result.setResultCode(VarsqlAppCode.EC_SQL_RESULT_CONVERT.code());
				ssrv= ((ResultSetConvertException)e).getSsrv();

				if(ssrv != null) {
					ssrv= new SqlSourceResultVO();
				}
				ssrv.setViewType(SqlDataConstants.VIEWTYPE.GRID.val());
			}else {
				boolean ssrvNullFlag = false;
				if(ssrv==null) {
					ssrvNullFlag = true;
					ssrv = new SqlSourceResultVO();
				}

				ssrv.setEndtime(System.currentTimeMillis());
				String tmpMsg = parseInfo.getMessage();
				tmpMsg = (tmpMsg  == null || "".equals(tmpMsg) ?"" :StringUtils.escape(parseInfo.getMessage(), EscapeType.html)+"<br/>");

				if(e instanceof ConnectionFactoryException) {
					if(((ConnectionFactoryException)e).getErrorCode() ==VarsqlAppCode.EC_DB_POOL_CLOSE.code()) {
						result.setResultCode(VarsqlAppCode.EC_DB_POOL_CLOSE.code());
					}else {
						result.setResultCode(VarsqlAppCode.EC_DB_POOL_ERROR.code());
					}
				}else {
					result.setResultCode(VarsqlAppCode.EC_SQL.code());
				}

				result.setMessage(tmpMsg+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));

				if(ssrvNullFlag) {
					result.setMessage(errorMsg);
				}
			}

			result.addCustoms("errorLine", sqldx);
			result.setItemOne(tmpSqlSource);

			if(VarsqlUtils.isRuntimelocal()) {
				logger.error("sqlData : {} ", e.getMessage(), e);
			}
		}finally{
			if(conn !=null){
				conn.setAutoCommit(true);
				JdbcUtils.close(conn);
			}
		}

		long enddt = System.currentTimeMillis();

		saveSqlHistory(SqlHistoryEntity.builder()
				.vconnid(sqlLogInfo.getVconnid())
				.viewid(sqlLogInfo.getViewid())
				.startTime(VarsqlUtils.getTimestamp(stddt))
				.endTime(VarsqlUtils.getTimestamp(enddt))
				.delayTime((int) ((enddt- stddt)/1000))
				.logSql(sqlExecuteInfo.getSql())
				.usrIp(sqlLogInfo.getUsrIp())
				.errorLog(errorMsg)
				.build());

		return  result;
	}

	/**
	 *
	 * @Method Name  : saveSqlHistory
	 * @Method 설명 : sql history 저장.
	 * @작성일   : 2020. 11. 04.
	 * @작성자   : ytkim
	 * @변경이력  :
	 * @param stmt
	 * @param maxRow
	 * @throws SQLException
	 */
	@Async(ResourceConfigConstants.APP_LOG_TASK_EXECUTOR)
	private void saveSqlHistory(SqlHistoryEntity sqlHistoryEntity) {
		try {
			sqlHistoryEntityRepository.save(sqlHistoryEntity);
		}catch(Throwable e) {
			logger.error(" sqlData sqlHistoryEntity : ", e);
		}
	}

	/**
	 *
	 * @Method Name  : setMaxRow
	 * @Method 설명 : row 갯수 셋팅
	 * @작성일   : 2015. 4. 9.
	 * @작성자   : ytkim
	 * @변경이력  :
	 * @param stmt
	 * @param maxRow
	 * @throws SQLException
	 */
	private void setMaxRow(Statement stmt, int maxRow) throws SQLException {
		stmt.setMaxRows(maxRow);
	}

	/**
	 *
	 * @param sqlExecuteInfo
	 * @Method Name  : getResultData
	 * @Method 설명 : 데이타 얻기
	 * @작성일   : 2015. 4. 9.
	 * @작성자   : ytkim
	 * @변경이력  :
	 * @param conn
	 * @param tmpSqlSource
	 * @param dbinfo
	 * @param vconnid
	 * @param maxRow
	 * @return
	 * @throws SQLException
	 */
	protected void getRequestSqlData(SqlExecuteDTO sqlExecuteInfo, Connection conn, SqlSource tmpSqlSource, DatabaseInfo dbInfo ,boolean gridKeyAlias) throws SQLException {
		Statement stmt = null;
		ResultSet rs  = null;
		SqlSourceResultVO ssrv = tmpSqlSource.getResult();

		int maxRow = sqlExecuteInfo.getLimit();

	    try{
	    	boolean hasResults;
			if(VarsqlStatementType.STATEMENT.equals(tmpSqlSource.getStatementType())){
				stmt  = conn.createStatement();
				setMaxRow(stmt, maxRow);
				hasResults = stmt.execute(tmpSqlSource.getQuery());
			}else if(VarsqlStatementType.CALLABLE.equals(tmpSqlSource.getStatementType())){
				CallableStatement callStatement = conn.prepareCall(tmpSqlSource.getQuery());
				//setMaxRow(callStatement, maxRow);
				hasResults = callStatement.execute();
				stmt= callStatement;
			}else{
				PreparedStatement pstmt = conn.prepareStatement(tmpSqlSource.getQuery());
				SQLParamUtils.setSqlParameter(pstmt, tmpSqlSource);
				setMaxRow(pstmt, maxRow);
				hasResults = pstmt.execute();

				stmt= pstmt;
			}

			if(hasResults) {
				rs = stmt.getResultSet();
				SQLResultSetUtils.resultSetHandler(rs, ssrv, sqlExecuteInfo, maxRow , gridKeyAlias);
				ssrv.setViewType(SqlDataConstants.VIEWTYPE.GRID.val());
				ssrv.setResultMessage(String.format("select count : %s ", ssrv.getResultCnt()));
			}else{
				ssrv.setViewType(SqlDataConstants.VIEWTYPE.MSG.val());
				ssrv.setResultCnt(stmt.getUpdateCount());

				if(VarsqlCommandType.isUpdateCountCommand(tmpSqlSource.getCommandType())) {
					ssrv.setResultMessage(String.format("%s count : %s", tmpSqlSource.getCommandType(), ssrv.getResultCnt()));
				}else {
					ssrv.setResultMessage(String.format("%s success", tmpSqlSource.getCommandType()));
				}
			}

			ssrv.setResultType(SqlDataConstants.RESULT_TYPE.SUCCESS.val());

	    }catch(SQLException e){
	    	ssrv.setViewType(SqlDataConstants.VIEWTYPE.MSG.val());
	    	ssrv.setResultType(SqlDataConstants.RESULT_TYPE.FAIL.val());
	    	ssrv.setResultMessage(String.format("error code :%s ;\nsql state : %s ;\nmessage : %s",e.getErrorCode() ,e.getSQLState() , e.getMessage()));
	    	logger.error(" sqlData : {}", tmpSqlSource.getQuery() ,e);
	    	throw new SQLException(ssrv.getResultMessage() , e);
		} finally {
	    	JdbcUtils.close(stmt, rs);
	    }
	}

	/**
	 *
	 * @Method Name  : sqlLogInsert
	 * @Method 설명 : 사용자 sql 로그 저장
	 * @작성일   : 2015. 5. 6.
	 * @작성자   : ytkim
	 * @변경이력  :
	 * @param tmpSqlSource
	 * @param ssrv
	 */
	@Async(ResourceConfigConstants.APP_LOG_TASK_EXECUTOR)
	private void sqlLogInsert(List<SqlStatisticsEntity> allSqlStatistics) {
		try{
			if(allSqlStatistics.size() == 1) {
				sqlStatisticsEntityRepository.save(allSqlStatistics.get(0));
			}else if(allSqlStatistics.size() > 1) {
				sqlStatisticsEntityRepository.saveAll(allSqlStatistics);
			}
	    }catch(Exception e){
	    	logger.error(" sqlLogInsert {}", e.getMessage() , e);
	    }
	}

	/**
	 * 데이타 내보내기.
	 * @param paramMap
	 */
	public void dataExport(ParamMap paramMap, SqlExecuteDTO sqlExecuteInfo, HttpServletResponse res) throws Exception {

		String exportType = sqlExecuteInfo.getExportType();

		String tmpName = sqlExecuteInfo.getObjectName();

		if(!sqlExecuteInfo.getBaseSchema().equals(sqlExecuteInfo.getSchema())) {
			tmpName = sqlExecuteInfo.getSchema()+"."+tmpName;
		}

		StringBuilder reqQuerySb= new StringBuilder().append("select * from ").append(tmpName).append(" where 1=1 ");

		String conditionQuery = paramMap.getString("conditionQuery");
		if(!StringUtils.isBlank(conditionQuery)) {
			if(StringUtils.lTrim(conditionQuery).startsWith("where")) {
				conditionQuery = conditionQuery.replaceFirst("where", "");
			}

			if(StringUtils.lTrim(conditionQuery).startsWith("and")) {
				conditionQuery = conditionQuery.replaceFirst("and", "");
			}

			conditionQuery =  " and " +conditionQuery;

			reqQuerySb.append(conditionQuery);
		}

		sqlExecuteInfo.setSqlParam("{}");
		sqlExecuteInfo.setSql(reqQuerySb.toString());

		String exportFileName = paramMap.getString("fileName", tmpName);

		String savePath = "c:/zzz/savePath";
		String downloadFilePath;
		OutputStream outstream = null;

		OutputStream downloadStream = res.getOutputStream();
		AbstractWriter writer = null;

		try {

			if("csv".equals(exportType)){
				exportFileName = exportFileName + ".csv";
				downloadFilePath =FileUtils.pathConcat(savePath,exportFileName);
				outstream = new FileOutputStream(downloadFilePath);
				writer = new  CSVWriter( outstream , ',' , VarsqlConstants.CHAR_SET);
			}else if("json".equals(exportType)){
				exportFileName = exportFileName + ".json";
				downloadFilePath =FileUtils.pathConcat(savePath,exportFileName);
				outstream = new FileOutputStream(downloadFilePath);

				writer = new JSONWriter(outstream ,"row" , VarsqlConstants.CHAR_SET);
			}else if("xml".equals(exportType)){
				exportFileName = exportFileName + ".xml";
				downloadFilePath =FileUtils.pathConcat(savePath,exportFileName);
				outstream = new FileOutputStream(downloadFilePath);
				writer = new XMLWriter(outstream,"row" , VarsqlConstants.CHAR_SET);
			}else if("excel".equals(exportType)){
				exportFileName = exportFileName + ".xlsx";
				downloadFilePath =FileUtils.pathConcat(savePath,exportFileName);
				outstream = new FileOutputStream(downloadFilePath);
				writer = new ExcelWriter(outstream);
			}else {
				exportFileName = exportFileName + ".sql";
				downloadFilePath =FileUtils.pathConcat(savePath,exportFileName);
				outstream = new FileOutputStream(downloadFilePath);
				writer = new SQLWriter(outstream, DBType.getDBType(sqlExecuteInfo.getDbType()), tmpName);
			}

			logger.debug("data export fileName :{} , query : {}", exportFileName, sqlExecuteInfo.getSql());

			AbstractSQLExecutorHandler handler = new AbstractSQLExecutorHandler(writer) {
				private boolean firstFlag = true;

				@Override
				public boolean handle(SQLHandlerParameter handleParam) {
					if(firstFlag) {
						if("insert".equals(exportType)) {
							((SQLWriter)getWriter()).setColumnInfos(handleParam.getColumnInfoList());
						}
						firstFlag =false;
					}

					try {
						getWriter().addRow(handleParam.getRowObject());
					} catch (IOException e) {
						logger.error(e.getMessage() , e);
					}
					return true;
				}

			};

			SQLExecuteResult ser = new SelectExecutor().execute(sqlExecuteInfo, handler);

			writer.write();

			VarsqlUtils.setResponseDownAttr(res, exportFileName);

			FileInputStream fileInputStream  = new FileInputStream(new File(downloadFilePath));

			byte[] buf = new byte[8192];

			int read = 0;
	        while ((read = fileInputStream.read(buf)) != -1){
	        	downloadStream.write(buf , 0, read);
	        }
	        downloadStream.flush();


		}catch(Exception e) {
			throw new DataDownloadException("sql data empty" , e);
		}finally {
			IOUtils.close(writer);
			IOUtils.close(outstream);
			IOUtils.close(downloadStream);
		}
	}
	/**
	 *
	 * @Method Name  : gridDownload
	 * @Method 설명 : 그리드 데이터 다운로드.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 9.
	 * @변경이력  :
	 * @param sqlGridDownloadInfo
	 * @param res
	 * @throws IOException
	 */
	public void gridDownload(SqlGridDownloadInfo sqlGridDownloadInfo, HttpServletResponse res) throws IOException {
		String exportType = sqlGridDownloadInfo.getExportType();

		List<GridColumnInfo> columnInfo = Arrays.asList(VartechUtils.jsonStringToObject(sqlGridDownloadInfo.getHeaderInfo(), GridColumnInfo[].class , true));

		//List<Map> downloadData = VartechUtils.jsonStringToObject(sqlGridDownloadInfo.getGridData(), ArrayList.class);

		logger.info("grid download : {} " , sqlGridDownloadInfo);


		String downloadName = "grid-data-download";

		try (OutputStream os = res.getOutputStream()){
			String jsonString = sqlGridDownloadInfo.getGridData();
			if("csv".equals(exportType)){
				VarsqlUtils.setResponseDownAttr(res, java.net.URLEncoder.encode(downloadName + ".csv",VarsqlConstants.CHAR_SET));
				DataExportUtil.jsonStringToCsv(jsonString, columnInfo, os);
			}else if("json".equals(exportType)){
				VarsqlUtils.setResponseDownAttr(res, java.net.URLEncoder.encode(downloadName + ".json",VarsqlConstants.CHAR_SET));
				DataExportUtil.jsonStringToJson(jsonString, columnInfo, os);
			}else if("xml".equals(exportType)){
				VarsqlUtils.setResponseDownAttr(res, java.net.URLEncoder.encode(downloadName + ".xml",VarsqlConstants.CHAR_SET));
				DataExportUtil.jsonStringToXml(jsonString, columnInfo , os);
			}else if("excel".equals(exportType)){
				VarsqlUtils.setResponseDownAttr(res, java.net.URLEncoder.encode(downloadName + ".xlsx",VarsqlConstants.CHAR_SET));
				DataExportUtil.jsonStringToExcel(jsonString, columnInfo , os);
			}

			if(os !=null) os.close();
		}catch(Exception e) {
			logger.error(" param {} ", sqlGridDownloadInfo);
			logger.error(" gridDownload {}", e.getMessage(), e);
		}
	}
}