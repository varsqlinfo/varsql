package com.varsql.core.task.sql;

import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.SqlDataConstants;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.exception.ResultSetConvertException;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.core.task.Task;
import com.varsql.core.task.transfer.TaskResult;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.StringUtils.EscapeType;

public class SQLTask implements Task{
	
	private final static Logger logger = LoggerFactory.getLogger(SQLTask.class);
	
	/** 오류 응답 metadata 의 실패 sql 순번 key */
	public static final String ERROR_LINE_KEY = "errorLine";

	/** 성공: body 는 실행 결과 목록(ListResponse), 실패: header 에 오류 코드/메시지, body 는 실패 sql(ItemResponse, metadata.errorLine) */
	private ResponseResult<?> result;
	private SqlStatementInfo ssi; 
	
	public SQLTask(SqlStatementInfo ssi) {
		this.ssi = ssi; 
		this.result = ResponseResult.ok();
	}

	@Override
	public void submit() throws Exception {
		
		ResponseResult<ListResponse<SqlSource>> parseInfo = SqlSourceBuilder.parseResponseResult(ssi.getSql(), ssi.getSqlParam(), DBVenderType.getDBType( ssi.getDatabaseInfo().getType() ));

		List<SqlSource> sqlList = parseInfo.getBody().getList();

		ArrayList<SqlSourceResultVO> reLst = new ArrayList<SqlSourceResultVO>();

		Connection conn = null;
		SqlSourceResultVO ssrv =null;
		
		String vconnid = ssi.getDatabaseInfo().getVconnid();

		SqlSource tmpSqlSource =null;
		int sqldx =0,sqlSize = sqlList.size();
		
		String errorMsg = "";
		try {
			conn = ConnectionFactory.getInstance().getConnection(vconnid);
			
			conn.setAutoCommit(false);

			for (sqldx =0;sqldx <sqlSize; sqldx++) {
				tmpSqlSource = sqlList.get(sqldx);
				
				logger.info("sql task execute : {}", tmpSqlSource.getQuery());

				ssrv = new SqlSourceResultVO();
				reLst.add(ssrv);
				tmpSqlSource.setResult(ssrv);
				ssrv.setStarttime(System.currentTimeMillis());

				ssrv = SQLUtils.sqlExecute(ssi, conn, tmpSqlSource, true);

				ssrv.setEndtime(System.currentTimeMillis());
				ssrv.setDelay((ssrv.getEndtime()- ssrv.getStarttime())/1000);
				ssrv.setResultMessage((ssrv.getDelay())+" SECOND : "+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));

				if(SqlDataConstants.VIEWTYPE.GRID.val().equals(ssrv.getViewType())) {
					break;
				}
			}
			
			result = ResponseResult.list(reLst);
			conn.commit();
		} catch (Throwable e ) {
			
			if (conn != null && !conn.isClosed()) conn.rollback(); 

			errorMsg = e.getMessage();

			VarsqlAppCode resultCode;
			String resultMessage = null;
			if(e instanceof ResultSetConvertException){
				resultCode = VarsqlAppCode.EC_SQL_RESULT_CONVERT;
				ssrv= ((ResultSetConvertException)e).getSsrv();

				if(ssrv == null) {	// 기존 코드는 != null 비교라 null 일 때 NPE 가 났다(varhub SqlDataExtractor 와 같이 수정)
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
				String parseMessage = parseInfo.getHeader().getResultMessage();
				String tmpMsg = (parseMessage == null || "".equals(parseMessage) ?"" :StringUtils.escape(parseMessage, EscapeType.html)+"<br/>");

				if(e instanceof ConnectionFactoryException) {
					if(((ConnectionFactoryException)e).getErrorCode() == VarsqlAppCode.EC_DB_POOL_CLOSE) {
						resultCode = VarsqlAppCode.EC_DB_POOL_CLOSE;
					}else {
						resultCode = VarsqlAppCode.EC_DB_POOL;
					}
				}else {
					resultCode = VarsqlAppCode.EC_SQL;
				}

				resultMessage = ssrvNullFlag ? errorMsg : tmpMsg+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html);
			}

			// status 는 기본값(200)으로 두고 결과는 resultCode 로 구분한다(기존 응답과 같은 값)
			result = ResponseResult.of(ResponseHeader.builder().resultCode(resultCode).resultMessage(resultMessage).build(),
					ItemResponse.of(tmpSqlSource==null?sqlList.get(0):tmpSqlSource, Map.of(ERROR_LINE_KEY, sqldx)));

			LoggerFactory.getLogger("sqlErrorLog").error("sqlData errorLine : {}", sqldx,e);
		}finally{
			if (conn != null && !conn.isClosed()) {
				conn.setAutoCommit(true);
				JdbcUtils.close(conn);
			}
		}
	}

	@Override
	public TaskResult result() {
		return TaskResult.builder()
				.customResult(this.result)
				.build();
	}
	
}
