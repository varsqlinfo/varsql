package com.varsql.core.task;

import java.util.Map;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobStatus;
import com.varsql.core.task.AbstractTaskTransfer;
import com.varsql.core.task.source.SourceReader;
import com.varsql.core.task.target.TargetWriter;
import com.varsql.core.task.transfer.SourceVO;
import com.varsql.core.task.transfer.TargetVO;
import com.varsql.core.task.transfer.TaskTransferBuilder;

public class TaskTransferExecutor extends AbstractTaskTransfer {

	public TaskTransferExecutor(TaskTransferBuilder taskTransferBuilder) {
		super(taskTransferBuilder);
	}

	@Override
	public void submit() throws Exception {
		
		SourceVO sourceVO = taskTransferBuilder.getSourceVo();
		TargetVO targetVO = taskTransferBuilder.getTargetVo();
		
		SourceReader sourceReader = sourceVO.getReadType().getSourceReader(sourceVO);
		TargetWriter targetWriter = targetVO.getWriteType().getTargetWriter(targetVO);
		
		sourceReader.read(new AbstractJobHandler() {
			
			@Override
			public JobStatus handler(Object obj) throws Exception {
				targetWriter.update((Map)obj);
				return null;
			}
		});
	}

}
