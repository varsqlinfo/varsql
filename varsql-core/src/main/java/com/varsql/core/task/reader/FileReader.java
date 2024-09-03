package com.varsql.core.task.reader;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.core.task.transfer.SourceVO;

public class FileReader extends AbstractSourceReader{
	
	public FileReader(SourceVO sourceVO) {
		super(sourceVO);
	}
	
	@Override
	public JobExecuteResult read(AbstractJobHandler handle) throws Exception {
		return null;
	}

	@Override
	public void close() throws Exception {
		
	}
}
