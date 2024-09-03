package com.varsql.core.task.reader;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;

public interface SourceReader {
	public JobExecuteResult read(AbstractJobHandler handle) throws Exception;
}
