package com.varsql.web.dto;

import java.util.List;

import com.varsql.web.constants.TaskConstants.DATA_INSERT_TYPE;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class TransferTargetVO {
	
	private DATA_INSERT_TYPE insertType;
	private String targetTable;
	private String insertSql;
	private List insertParameter;
	
	public void setInsertType(String insertType) {
		this.insertType = DATA_INSERT_TYPE.stringToValue(insertType);
	}
}
