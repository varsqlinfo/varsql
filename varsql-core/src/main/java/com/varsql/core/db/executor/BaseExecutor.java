package com.varsql.core.db.executor;

import java.util.List;

import com.varsql.core.db.valueobject.SqlStatementInfo;

public abstract class BaseExecutor implements Executor{

	@Override
	public int update(SqlStatementInfo statementInfo) {
		// TODO Auto-generated method stub
		return 0;
	}

	@Override
	public void update(SqlStatementInfo statementInfo, ExecutorHandler resultHandler) {
//		Connection conn = null;
//
//		long stddt = System.currentTimeMillis();
//
//		SqlSource tmpSqlSource =null;
//		int sqldx =0,sqlSize = sqlList.size();
//
//		String errorMsg = "";
//		try {
//			conn = ConnectionFactory.getInstance().getConnection(statementInfo.getVconnid());
//			conn.setAutoCommit(false);
//			
//			for (sqldx =0;sqldx <sqlSize; sqldx++) {
//				tmpSqlSource = sqlList.get(sqldx);
//
//				ssrv = new SqlSourceResultVO();
//				reLst.add(ssrv);
//				tmpSqlSource.setResult(ssrv);
//				ssrv.setStarttime(System.currentTimeMillis());
//
//				getRequestSqlData(sqlExecuteInfo, conn, tmpSqlSource, dbinfo, true);
//
//				ssrv.setEndtime(System.currentTimeMillis());
//				ssrv.setDelay((ssrv.getEndtime()- ssrv.getStarttime())/1000);
//				ssrv.setResultMessage((ssrv.getDelay())+" SECOND : "+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));
//
//				sqlLogInfo.setStartTime(ssrv.getStarttime());
//				sqlLogInfo.setCommandType(tmpSqlSource.getCommandType());
//				sqlLogInfo.setEndTime(ssrv.getEndtime());
//				
//				allSqlStatistics.add(SqlStatisticsEntity.builder()
//					.vconnid(sqlLogInfo.getVconnid())
//					.viewid(sqlLogInfo.getViewid())
//					.startTime(VarsqlUtils.getLocalDateTime(sqlLogInfo.getStartTime()))
//					.endTime(VarsqlUtils.getLocalDateTime(sqlLogInfo.getEndTime()))
//					.delayTime(sqlLogInfo.getDelayTime())
//					.sMm(sqlLogInfo.getSMm())
//					.sDd(sqlLogInfo.getSDd())
//					.sHh(sqlLogInfo.getSHh())
//					.resultCount(sqlLogInfo.getResultCount())
//					.commandType(sqlLogInfo.getCommandType())
//					.build());
//
//				if(SqlDataConstants.VIEWTYPE.GRID.val().equals(ssrv.getViewType())) {
//					break;
//				}
//			}
//			
//			sqlLogInsert(allSqlStatistics);
//
//			result.setItemList(reLst);
//			conn.commit();
//		} catch (Throwable e ) {
//			if(conn != null) conn.rollback();
//
//			errorMsg = e.getMessage();
//
//			if(e instanceof VarsqlResultConvertException){
//				result.setResultCode(VarsqlAppCode.EC_SQL_RESULT_CONVERT.code());
//				ssrv= ((VarsqlResultConvertException)e).getSsrv();
//				ssrv.setViewType(SqlDataConstants.VIEWTYPE.GRID.val());
//			}else {
//				boolean ssrvNullFlag = false;
//				if(ssrv==null) {
//					ssrvNullFlag = true;
//					ssrv = new SqlSourceResultVO();
//				}
//
//				ssrv.setEndtime(System.currentTimeMillis());
//				String tmpMsg = parseInfo.getMessage();
//				tmpMsg = (tmpMsg  == null || "".equals(tmpMsg) ?"" :StringUtils.escape(parseInfo.getMessage(), EscapeType.html)+"<br/>");
//
//				if(e instanceof ConnectionFactoryException) {
//					if(((ConnectionFactoryException)e).getErrorCode() ==VarsqlAppCode.EC_DB_POOL_CLOSE.code()) {
//						result.setResultCode(VarsqlAppCode.EC_DB_POOL_CLOSE.code());
//					}else {
//						result.setResultCode(VarsqlAppCode.EC_DB_POOL_ERROR.code());
//					}
//				}else {
//					result.setResultCode(VarsqlAppCode.EC_SQL.code());
//				}
//
//				result.setMessage(tmpMsg+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));
//
//				if(ssrvNullFlag) {
//					result.setMessage(errorMsg);
//				}
//			}
//
//			result.addCustoms("errorLine", sqldx);
//			result.setItemOne(tmpSqlSource);
//
//			if(VarsqlUtils.isRuntimelocal()) {
//				logger.error("sqlData : {} ", e.getMessage(), e);
//			}
//		}finally{
//			if(conn !=null){
//				conn.setAutoCommit(true);
//				JdbcUtils.close(conn);
//			}
//		}
		
	}

	@Override
	public <E> List<E> select(SqlStatementInfo statementInfo) {
		// TODO Auto-generated method stub
		return null;
	}

	@Override
	public void select(SqlStatementInfo statementInfo, ExecutorHandler resultHandler) {
		// TODO Auto-generated method stub
		
	}

}
