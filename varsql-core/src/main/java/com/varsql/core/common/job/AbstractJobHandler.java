package com.varsql.core.common.job;

public abstract class AbstractJobHandler implements JobHandler {
	long total = 0;

	long success = 0;
	
	long fail = 0;
	
	long error = 0;

	public long getTotal() {
		return total;
	}

	public void increaseTotal() {
		++total;
	}

	public long getFail() {
		return fail;
	}

	public void increaseFail() {
		++this.fail;
	}

	public long getError() {
		return error;
	}

	public void increaseError() {
		++this.error;
	}

	public long getSuccess() {
		return success;
	}

	public void increaseSuccess() {
		++this.success;
	}
	
	
	
	
}
