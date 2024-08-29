package com.varsql.core.task.source;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobExecuteResult;

public interface SourceReader {
	public JobExecuteResult read(AbstractJobHandler handle) throws Exception;
}
