package com.varsql.web.dto;

import java.util.List;

import com.varsql.web.constants.TaskConstants.DATA_SELECT_TYPE;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class TransferSourceVO {
	private DATA_SELECT_TYPE selectType;
	private String sourceTable;
	private String sql;
	private List parameter;
	
	public void setSelectType(String selectType) {
		this.selectType = DATA_SELECT_TYPE.stringToValue(selectType);
	}
}
