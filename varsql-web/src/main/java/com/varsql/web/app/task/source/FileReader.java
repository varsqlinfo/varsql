package com.varsql.web.app.task.source;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;
import com.varsql.web.dto.transfer.SourceVO;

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
