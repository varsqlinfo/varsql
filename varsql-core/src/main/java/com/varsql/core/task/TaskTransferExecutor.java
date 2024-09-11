package com.varsql.core.task;

import java.util.Map;

import com.varsql.core.common.job.AbstractJobHandler;
import com.varsql.core.common.job.JobStatus;
import com.varsql.core.task.reader.AbstractSourceReader;
import com.varsql.core.task.transfer.SourceVO;
import com.varsql.core.task.transfer.TargetVO;
import com.varsql.core.task.transfer.TaskResult;
import com.varsql.core.task.transfer.TaskTransferBuilder;
import com.varsql.core.task.writer.AbstractTargetWriter;

public class TaskTransferExecutor extends AbstractTaskTransfer {
	
	private TaskResult result;

	public TaskTransferExecutor(TaskTransferBuilder taskTransferBuilder) {
		super(taskTransferBuilder);
	}

	@Override
	public void submit() throws Exception {
		
		SourceVO sourceVO = taskTransferBuilder.getSourceVo();
		TargetVO targetVO = taskTransferBuilder.getTargetVo();
		
		AbstractTargetWriter targetWriter = targetVO.getWriteType().getTargetWriter(targetVO);		
		
		AbstractJobHandler handler = new AbstractJobHandler() {
			
			@Override
			public JobStatus handler(Object obj) throws Exception {
				targetWriter.update((Map)obj);
				return JobStatus.SUCCESS;
			}
		};
		
		try(
				AbstractSourceReader sourceReader = sourceVO.getSourceType().getSourceReader(sourceVO, handler);
		){
			sourceReader.read();
			
			result = TaskResult.builder()
					.readFail(handler.getFail())
					.readTotal(handler.getTotal())
					.writeTotal(targetWriter.getTotalCount())
					.writeSuccess(targetWriter.getSuccessCount())
					.writeFail(targetWriter.getFailCount())
					.writeUpdate(targetWriter.getUpdateCount())
					.writeInsert(targetWriter.getInsertCount())
					.build();
			
			targetWriter.close();
			sourceReader.close();
			
		}finally {
			targetWriter.close();
		}
	}

	@Override
	public TaskResult result() {
		return result;
	}
	
	

}
