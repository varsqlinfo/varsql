package com.varsql.web.app.task.source;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.web.dto.transfer.SourceVO;

public abstract class AbstractSourceReader implements SourceReader, AutoCloseable {
	
	protected SourceVO sourceVO;
	protected ProgressInfo progressInfo;
	
	public AbstractSourceReader(SourceVO sourceVO) {
		this(sourceVO, null);
	}
	public AbstractSourceReader(SourceVO sourceVO, ProgressInfo progressInfo) {
		this.sourceVO = sourceVO;
		this.progressInfo = progressInfo;
	}
}
