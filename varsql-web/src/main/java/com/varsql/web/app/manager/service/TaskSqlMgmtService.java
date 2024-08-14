package com.varsql.web.app.manager.service;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.BeanUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.SqlDataConstants;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.ConnectionFactoryException;
import com.varsql.core.exception.ResultSetConvertException;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.core.sql.builder.SqlSource;
import com.varsql.core.sql.builder.SqlSourceBuilder;
import com.varsql.core.sql.builder.SqlSourceResultVO;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.dto.task.TaskSqlRequestDTO;
import com.varsql.web.dto.task.TaskSqlResponseDTO;
import com.varsql.web.exception.DatabaseNotFoundException;
import com.varsql.web.exception.TaskNotFoundException;
import com.varsql.web.model.base.AbstractRegAuditorModel;
import com.varsql.web.model.entity.sql.SqlStatisticsEntity;
import com.varsql.web.model.entity.task.TaskSqlEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.task.TaskSqlRepository;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlBeanUtils;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.DataMap;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.app.beans.SearchParameter;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.utils.StringUtils.EscapeType;
import com.vartech.common.utils.VartechUtils;

/**
 * sql task service
 * 
 * @author ytkim
 *
 */
@Component
public class TaskSqlMgmtService {
	private final static Logger logger = LoggerFactory.getLogger(TaskSqlMgmtService.class);
	
	@Autowired
	private TaskSqlRepository taskSqlRepository;
	
	@Autowired
	private DBConnectionEntityRepository dbConnectionEntityRepository;
	
	/**
	 * 목록 
	 * 
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult list(SearchParameter searchParameter) {
		Sort sort =Sort.by(Sort.Direction.DESC, AbstractRegAuditorModel.REG_DT);
		
		Page<TaskSqlResponseDTO> result = taskSqlRepository.findAllByNameContaining(searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter, sort));
		
		return VarsqlUtils.getResponseResult(result.getContent(), result.getTotalElements(), searchParameter);
	}

	/**
	 * 정보 저장.  
	 *
	 * @param dto
	 * @return
	 */
	public ResponseResult save(TaskSqlRequestDTO dto) {
		TaskSqlEntity tse;
		
		logger.debug("save :{}", dto);
		
		if(!StringUtils.isBlank(dto.getTaskId())) {
			tse = taskSqlRepository.findByTaskId(dto.getTaskId());
			
			if(tse == null) {
				throw new TaskNotFoundException("id not found : "+ dto.getTaskId());
			}
			BeanUtils.copyProperties(dto.toEntity(), tse, "taskId");
		}else {
			tse = dto.toEntity();
		}
		
		taskSqlRepository.save(tse);
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 * 정보 삭제. 
	 *
	 * @param taskId
	 * @return
	 */
	public ResponseResult remove(String taskId) {
		TaskSqlEntity deleteItem = taskSqlRepository.findByTaskId(taskId);
		
		if(deleteItem == null) {
			throw new TaskNotFoundException("id not found : "+ taskId);
		}
		
		taskSqlRepository.delete(deleteItem);
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}
	
	/**
	 * 정보 복사 
	 *
	 * @param taskId
	 * @return
	 */
	public ResponseResult copyInfo(String taskId) {
		
		TaskSqlEntity copyInfo = taskSqlRepository.findByTaskId(taskId);
		
		TaskSqlEntity copyEntity = VarsqlBeanUtils.copyEntity(copyInfo);
	    copyEntity.setTaskId(null);
	    copyEntity.setTaskName(copyEntity.getTaskName() + "-copy");
	    
	    taskSqlRepository.save(copyEntity);
	    
	    return VarsqlUtils.getResponseResultItemOne(1);
	}
	
	/**
	 * sql task 실행. 
	 * 
	 * @param taskId
	 * @param string 
	 * @return
	 * @throws SQLException 
	 */
	public ResponseResult execute(String taskId, DataMap reqParam, String ip) throws SQLException {
		ResponseResult result = new ResponseResult();
		
		TaskSqlEntity item = taskSqlRepository.findByTaskId(taskId);
		
		if(item == null) {
			throw new TaskNotFoundException("id not found : "+ taskId);
		}
		
		DatabaseInfo dbinfo = dbConnectionEntityRepository.findDatabaseInfo(item.getVconnid());
		
		if(dbinfo==null) {
			throw new DatabaseNotFoundException(String.format("[%s] db not found ", item.getVconnid()));
		}
		
		SqlStatementInfo ssi = new SqlStatementInfo();
		
		Map sqlParamMap = SQLUtils.stringParamListToMap(item.getParameter());
		
		ssi.setDatabaseInfo(dbinfo);
		ssi.setSql(item.getSql());
		ssi.setSqlParam(VartechUtils.objectToJsonString(sqlParamMap));
		
		ResponseResult parseInfo = SqlSourceBuilder.parseResponseResult(ssi.getSql(), sqlParamMap, DBVenderType.getDBType( dbinfo.getType() ));

		List<SqlSource> sqlList = parseInfo.getList();

		int limit = ssi.getLimit();
		limit = limit <= 0 ? SqlDataConstants.DEFAULT_LIMIT_ROW_COUNT : limit;

		if(!SecurityUtil.isAdmin()) {
			ssi.setLimit(limit > dbinfo.getMaxSelectCount() ? dbinfo.getMaxSelectCount() : limit);
		}

		ArrayList<SqlSourceResultVO> reLst = new ArrayList<SqlSourceResultVO>();

		Connection conn = null;
		SqlSourceResultVO ssrv =null;
		
		String vconnid = item.getVconnid();

		SqlSource tmpSqlSource =null;
		int sqldx =0,sqlSize = sqlList.size();
		
		ssi.setRequid$$(reqParam.getString(HttpParamConstants.REQ_UID));
		ssi.setIp(ip);

		String errorMsg = "";
		try {
			conn = ConnectionFactory.getInstance().getConnection(vconnid);
			
			conn.setAutoCommit(false);

			List<SqlStatisticsEntity> allSqlStatistics = new LinkedList<SqlStatisticsEntity>();
			for (sqldx =0;sqldx <sqlSize; sqldx++) {
				tmpSqlSource = sqlList.get(sqldx);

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
			
			result.setList(reLst);
			conn.commit();
		} catch (Throwable e ) {
			
			if (conn != null && !conn.isClosed()) conn.rollback(); 

			errorMsg = e.getMessage();

			if(e instanceof ResultSetConvertException){
				result.setResultCode(VarsqlAppCode.EC_SQL_RESULT_CONVERT);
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
					if(((ConnectionFactoryException)e).getErrorCode() == VarsqlAppCode.EC_DB_POOL_CLOSE) {
						result.setResultCode(VarsqlAppCode.EC_DB_POOL_CLOSE);
					}else {
						result.setResultCode(VarsqlAppCode.EC_DB_POOL);
					}
				}else {
					result.setResultCode(VarsqlAppCode.EC_SQL);
				}

				result.setMessage(tmpMsg+StringUtils.escape(ssrv.getResultMessage(), EscapeType.html));

				if(ssrvNullFlag) {
					result.setMessage(errorMsg);
				}
			}

			result.addCustomMapAttribute("errorLine", sqldx);
			result.setItemOne(tmpSqlSource==null?sqlList.get(0):tmpSqlSource);

			LoggerFactory.getLogger("sqlErrorLog").error("sqlData errorLine : {}", sqldx,e);
		}finally{
			if (conn != null && !conn.isClosed()) {
				conn.setAutoCommit(true);
				JdbcUtils.close(conn);
			}
			
			// request 실행 취소 정보 제거
			if(!StringUtils.isBlank(ssi.getRequid$$())) {
				SqlExecuteManager.getInstance().removeStatementInfo(ssi.getRequid$$());
			}
		}
		
		return result; 
	}

}
