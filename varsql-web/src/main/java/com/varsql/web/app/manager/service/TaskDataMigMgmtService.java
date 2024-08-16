package com.varsql.web.app.manager.service;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import javax.validation.Valid;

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
import com.varsql.web.dto.task.TaskSqlResponseDTO;
import com.varsql.web.dto.task.TaskTransperRequestDTO;
import com.varsql.web.dto.task.TaskTransperResponseDTO;
import com.varsql.web.exception.TaskNotFoundException;
import com.varsql.web.model.base.AbstractRegAuditorModel;
import com.varsql.web.model.entity.sql.SqlStatisticsEntity;
import com.varsql.web.model.entity.task.TaskSqlEntity;
import com.varsql.web.model.entity.task.TaskTransperEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.task.TaskTransperRepository;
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
 * table data mig task service
 * 
 * @author ytkim
 *
 */
@Component
public class TaskDataMigMgmtService {
	private final static Logger logger = LoggerFactory.getLogger(TaskDataMigMgmtService.class);
	
	@Autowired
	private TaskTransperRepository taskTransperRepository;
	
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
		
		Page<TaskTransperResponseDTO> result = taskTransperRepository.findAllByNameContaining(searchParameter.getKeyword(), VarsqlUtils.convertSearchInfoToPage(searchParameter, sort));
		
		return VarsqlUtils.getResponseResult(result.getContent(), result.getTotalElements(), searchParameter);
	}

	/**
	 * 정보 저장.  
	 *
	 * @param dto
	 * @return
	 */
	public ResponseResult save(TaskTransperRequestDTO dto) {
		TaskTransperEntity tse;
		
		logger.debug("save :{}", dto);
		
		if(!StringUtils.isBlank(dto.getTaskId())) {
			tse = taskTransperRepository.findByTaskId(dto.getTaskId());
			
			if(tse == null) {
				throw new TaskNotFoundException("id not found : "+ dto.getTaskId());
			}
			BeanUtils.copyProperties(dto.toEntity(), tse, "taskId");
		}else {
			tse = dto.toEntity();
		}
		
		taskTransperRepository.save(tse);
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 * 정보 삭제. 
	 *
	 * @param taskId
	 * @return
	 */
	public ResponseResult remove(String taskId) {
		TaskTransperEntity deleteItem = taskTransperRepository.findByTaskId(taskId);
		
		if(deleteItem == null) {
			throw new TaskNotFoundException("id not found : "+ taskId);
		}
		
		taskTransperRepository.delete(deleteItem);
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}
	
	/**
	 * 정보 복사 
	 *
	 * @param taskId
	 * @return
	 */
	public ResponseResult copyInfo(String taskId) {
		
		TaskTransperEntity copyInfo = taskTransperRepository.findByTaskId(taskId);
		
		TaskTransperEntity copyEntity = VarsqlBeanUtils.copyEntity(copyInfo);
	    copyEntity.setTaskId(null);
	    copyEntity.setTaskName(copyEntity.getTaskName() + "-copy");
	    
	    taskTransperRepository.save(copyEntity);
	    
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
		
		TaskTransperEntity item = taskTransperRepository.findByTaskId(taskId);
		
		if(item == null) {
			throw new TaskNotFoundException("id not found : "+ taskId);
		}
		
		// 실행 처리 할것. 
		
		return result; 
	}

}
