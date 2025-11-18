package com.varsql.web.scheduler.task;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.NotFoundException;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.core.task.Task;
import com.varsql.core.task.sql.SQLTask;
import com.varsql.web.exception.DatabaseNotFoundException;
import com.varsql.web.model.entity.task.TaskSqlEntity;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.repository.task.TaskSqlRepository;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.constants.RequestResultCode;

@Component
public class SqlTaskService {
	
	@Autowired
	private TaskSqlRepository taskSqlRepository;
	
	@Autowired
	private DBConnectionEntityRepository dbConnectionEntityRepository;
	
	public ResponseResult execute(String taskId) {
		TaskSqlEntity item = taskSqlRepository.findByTaskId(taskId);
		
		if(item == null) {
			throw new NotFoundException(String.format("[%s] task not found ",  taskId));
		}
		
		DatabaseInfo dbinfo = dbConnectionEntityRepository.findDatabaseInfo(item.getVconnid());
		
		if(dbinfo==null) {
			throw new DatabaseNotFoundException(String.format("[%s] db not found ", item.getVconnid()));
		}
		
		SqlStatementInfo ssi = new SqlStatementInfo();
		
		ssi.setDatabaseInfo(dbinfo);
		ssi.setSql(item.getSql());
		ssi.setSqlParamMap(SQLUtils.stringParamListToMap(item.getParameter()));
		
		ssi.setLimit(-1);

		Task sqlTask = new SQLTask(ssi);
		
		try {
			sqlTask.submit();
			
			
			
			return sqlTask.result().getCustomResult();
		} catch (Exception e) {
			return ResponseResult.builder().status(RequestResultCode.ERROR.getCode()).message(e.getMessage()).build();
		}

	}
}
