package com.varsql.core.task.target;

import java.util.Map;

import com.varsql.core.task.transfer.TargetVO;

public class DBWriter extends AbstractTargetWriter {

	public DBWriter(TargetVO targetVO) {
		super(targetVO);
		// TODO Auto-generated constructor stub
	}

	@Override
	public void update(Map data) {
		System.out.println("data : "+ data);
		
	}

	@Override
	public void close() throws Exception {
		// TODO Auto-generated method stub
		
	}

}
