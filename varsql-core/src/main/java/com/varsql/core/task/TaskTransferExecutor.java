package com.varsql.core.task;

import java.util.Map;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobStatus;
import com.varsql.core.task.reader.AbstractSourceReader;
import com.varsql.core.task.transfer.SourceVO;
import com.varsql.core.task.transfer.TargetVO;
import com.varsql.core.task.transfer.TaskTransferBuilder;
import com.varsql.core.task.writer.AbstractTargetWriter;

public class TaskTransferExecutor extends AbstractTaskTransfer {

	public TaskTransferExecutor(TaskTransferBuilder taskTransferBuilder) {
		super(taskTransferBuilder);
	}

	@Override
	public void submit() throws Exception {
		
		SourceVO sourceVO = taskTransferBuilder.getSourceVo();
		TargetVO targetVO = taskTransferBuilder.getTargetVo();
		
		
		try(
			AbstractSourceReader sourceReader = sourceVO.getReadType().getSourceReader(sourceVO);
			AbstractTargetWriter targetWriter = targetVO.getWriteType().getTargetWriter(targetVO);
		){
		
			sourceReader.read(new AbstractJobHandler() {
				
				@Override
				public JobStatus handler(Object obj) throws Exception {
					targetWriter.update((Map)obj);
					return null;
				}
			});
			
			targetWriter.close();
			sourceReader.close();
		}
	}

}
