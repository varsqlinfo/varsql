package com.varsql.core.task.reader;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.common.job.JobStatus;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.exception.NotFoundException;
import com.varsql.core.sql.executor.SelectExecutor;
import com.varsql.core.sql.executor.handler.SelectExecutorHandler;
import com.varsql.core.sql.executor.handler.SelectInfo;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.core.task.TaskConstants.DATA_READ_TYPE;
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
		if(DATA_READ_TYPE.TABLE.equals(sourceVO.getReadType())) {
			sql = SQLUtils.generateSelectQuery(sourceVO.getSource(), "", DBVenderType.getDBType(databaseInfo.getType()));
		}else {
			sql = sourceVO.getSource();
		}
		
		if(StringUtils.isBlank(sql)) {
			throw new NotFoundException(" sql info not valid : "+sourceVO);
		}
		
		seDto.setSql(sql);
		seDto.setUseColumnAlias(false);
		seDto.setSqlParam("{}");
		
		ProgressInfo progressInfo = sourceVO.getProgressInfo();
		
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
					logger.error(e.getMessage(), e);
					return false;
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
