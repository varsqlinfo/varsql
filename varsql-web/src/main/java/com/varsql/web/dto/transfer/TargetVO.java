package com.varsql.web.dto.transfer;

import java.util.List;

import com.varsql.web.constants.TaskConstants.DATA_WRITE_TYPE;
import com.vartech.common.constants.EnumCommon;

import lombok.Getter;
import lombok.Setter;


/**
 * data transfer target vo
 * 
 * @author ytkim
 *
 */
@Getter
@Setter
public class TargetVO {
	
	private DATA_WRITE_TYPE writeType;
	
	private String info;
	
	private List writeParameter;
	
	private Object typeInfo;
	
	public void setInsertType(String insertType) {
		this.writeType = EnumCommon.getValueOf(DATA_WRITE_TYPE.class, insertType);
	}

	@SuppressWarnings("unchecked")
	public <T> T getTypeInfo() {
        return (T)this.typeInfo;
    }
	
}
