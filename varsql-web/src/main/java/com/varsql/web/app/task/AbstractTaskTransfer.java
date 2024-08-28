package com.varsql.web.app.task;

import com.varsql.web.dto.transfer.SourceVO;
import com.varsql.web.dto.transfer.TargetVO;

public interface AbstractTaskTransfer {
	public void transfer(SourceVO sourve, TargetVO target);
}
