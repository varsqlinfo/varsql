package com.varsql.core.task;

import com.varsql.core.task.transfer.TaskTransferBuilder;

public abstract class AbstractTaskTransfer implements TaskTransfer {
	
	protected TaskTransferBuilder taskTransferBuilder; 
	
	public AbstractTaskTransfer(TaskTransferBuilder taskTransferBuilder) {
		this.taskTransferBuilder = taskTransferBuilder;
	}
}
