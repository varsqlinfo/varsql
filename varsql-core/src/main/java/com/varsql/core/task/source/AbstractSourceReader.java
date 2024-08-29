package com.varsql.core.task.source;

import com.varsql.core.task.transfer.SourceVO;

public abstract class AbstractSourceReader implements SourceReader, AutoCloseable {
	
	protected SourceVO sourceVO;
	
	public AbstractSourceReader(SourceVO sourceVO) {
		this.sourceVO = sourceVO;
	}
}
