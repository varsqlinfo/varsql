package com.varsql.core.task.reader;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.common.job.JobStatus;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.NotFoundException;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.sql.SQLTemplateCode;
import com.varsql.core.sql.executor.SelectExecutor;
import com.varsql.core.sql.executor.handler.SelectExecutorHandler;
import com.varsql.core.sql.executor.handler.SelectInfo;
import com.varsql.core.sql.template.SQLTemplateFactory;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.core.task.TaskConstants.DB_READ_TYPE;
import com.varsql.core.task.TaskConstants.SOURCE_TYPE;
import com.varsql.core.task.transfer.SourceVO;
import com.vartech.common.io.writer.AbstractWriter;
import com.vartech.common.utils.StringUtils;

public class DBReader extends AbstractSourceReader{
	private final Logger logger = LoggerFactory.getLogger(DBReader.class);
	
	public DBReader(SourceVO sourceVO) {
		super(sourceVO);
	}
	
	@Override
	public JobExecuteResult read(AbstractJobHandler handler) throws Exception {
		
		AbstractWriter writer = null;
		
		SqlStatementInfo seDto = new SqlStatementInfo();
		seDto.setLimit(-1);
		
		DatabaseInfo databaseInfo = sourceVO.getTypeInfo();
		
		seDto.setDatabaseInfo(databaseInfo);
		String sql ="";
		if(SOURCE_TYPE.TABLE.equals(sourceVO.getSourceType())) {
			sql = SQLUtils.generateSelectQuery(sourceVO.getSource(), "", DBVenderType.getDBType(databaseInfo.getType()));
		}else if(SOURCE_TYPE.SQL.equals(sourceVO.getSourceType())) {
			sql = sourceVO.getSource();
		}
		
		if(StringUtils.isBlank(sql)) {
			throw new NotFoundException(" sql info not valid : "+sourceVO);
		}
		
		seDto.setSql(sql);
		seDto.setUseColumnAlias(false);
		seDto.setSqlParam("{}");
		
		ProgressInfo progressInfo = sourceVO.getProgressInfo();
		JobExecuteResult jer;
		
		if(DB_READ_TYPE.CURSOR.equals(sourceVO.getReadType())) {
			jer = cursorRead(seDto, progressInfo, handler, writer);
		}else {
			jer = pagingRead(seDto, progressInfo, handler, writer);
		}
		
		return jer; 
		
	}
	
	/**
	 * 데이터를 페이지 단위로 읽어서 처리
	 * 
	 * @param seDto
	 * @param progressInfo
	 * @param handler
	 * @param writer
	 * @return
	 * @throws SQLException 
	 */
	private JobExecuteResult pagingRead(SqlStatementInfo seDto, ProgressInfo progressInfo, AbstractJobHandler handler,
			AbstractWriter writer) throws SQLException {
		
		DBVenderType dbType = DBVenderType.getDBType(seDto.getDatabaseInfo().getType());
		
		String sourceQuery = seDto.getSql();
		Map templateParam = new HashMap();
		
		templateParam.put("selectQuery", sourceQuery);
		
		PreparedStatement stmt;
		
		try(Connection conn = ConnectionFactory.getInstance().getConnection(seDto.getDatabaseInfo().getVconnid());
				){
			
			String countQuery = SQLTemplateFactory.getInstance().sqlRender(dbType, SQLTemplateCode.TABLE.selectCount, templateParam);
			
			logger.debug("count query : {}", countQuery);
			
			seDto.setSql(countQuery);
			
			// 카운트 구하기
			Map map  = SQLUtils.executeQueryOneItem(seDto, conn);
			
			if(map == null) throw new VarsqlRuntimeException(VarsqlAppCode.EC_TASK, "count data null");
			
			int totalCount = Integer.parseInt(map.getOrDefault("cnt", "0").toString());
			
			int fetchCount =1000;
			
			Map queryParam = new HashMap();
			queryParam.put("pageSize", fetchCount);
			
			String pagingQuery = SQLTemplateFactory.getInstance().sqlRender(dbType, SQLTemplateCode.TABLE.selectPaging, templateParam);
			
			int loopCount = totalCount/fetchCount + (totalCount%fetchCount==0?0:1);
			for(int i =0;i < loopCount; i++) {
				int startIdx = i*fetchCount; 
				
				queryParam.put("startRow", startIdx);
				queryParam.put("endRow", startIdx+ fetchCount);
				
				logger.debug("select info : {}", queryParam);
				
			}
			
		}
		
		return null;
	}
	
	/**
	 * 데이터를 커서를 이동해서 하나씩 read
	 * 
	 * @param seDto
	 * @param progressInfo
	 * @param handler
	 * @param writer
	 * @return
	 * @throws SQLException
	 */
	private JobExecuteResult cursorRead(SqlStatementInfo seDto, ProgressInfo progressInfo, AbstractJobHandler handler, AbstractWriter writer) throws SQLException {
		// 페이징 처리 할것. 
		// cursor 과 페이징.
		
		JobExecuteResult jer = new SelectExecutor().execute(seDto, new SelectExecutorHandler(writer) {
			private int rowIdx = 0;

			public boolean handle(SelectInfo handleParam) {

				if(progressInfo != null) {
					progressInfo.setProgressContentLength(++rowIdx);
				}

				Object rowObj = handleParam.getRowObject();
				
				handler.increaseTotal();
				
				try {
					JobStatus jobStatus = handler.handler(rowObj);
					
					if(JobStatus.COMPLETED.equals(jobStatus)) {
						handler.increaseSuccess();
					}else if(JobStatus.FAIL.equals(jobStatus)) {
						handler.increaseFail();
					}
				} catch (Exception e) {
					handler.increaseFail();
					logger.error("error row idx : {}, info : {}", rowIdx, rowObj);
					throw new VarsqlRuntimeException(VarsqlAppCode.EC_TASK, e);
				}
				return true;
			}
		});
		
		return jer; 
		
	}

	@Override
	public void close() throws Exception {
		
	}
}
