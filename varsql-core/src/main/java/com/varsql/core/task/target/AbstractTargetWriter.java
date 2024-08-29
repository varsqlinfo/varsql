package com.varsql.core.task.target;

import com.varsql.core.task.transfer.TargetVO;

public abstract class AbstractTargetWriter implements TargetWriter, AutoCloseable {
	
	protected TargetVO targetVO;
	
	public AbstractTargetWriter(TargetVO targetVO) {
		this.targetVO = targetVO;
	}
}
