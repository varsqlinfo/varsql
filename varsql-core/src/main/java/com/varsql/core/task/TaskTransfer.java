package com.varsql.core.task;

import com.varsql.core.task.transfer.TaskResult;

public interface TaskTransfer {
	public void submit()throws Exception;
	
	public TaskResult result();
}
