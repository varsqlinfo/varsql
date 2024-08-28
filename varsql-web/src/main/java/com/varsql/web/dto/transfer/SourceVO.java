package com.varsql.web.dto.transfer;

import com.varsql.web.constants.TaskConstants.DATA_READ_TYPE;
import com.vartech.common.constants.EnumCommon;

import lombok.Getter;
import lombok.Setter;
import lombok.ToString;


/**
 * data transfer source vo
 *  
 * @author ytkim
 *
 */
@Getter
@Setter
@ToString
public class SourceVO {
	private DATA_READ_TYPE readType;
	
	private String info;
	
	private String readParameter;
	
	private Object typeInfo;
	
	public void setReadType(String selectType) {
		this.readType = EnumCommon.getValueOf(DATA_READ_TYPE.class, selectType);
	}
	
	@SuppressWarnings("unchecked")
	public <T> T getTypeInfo() {
        return (T)this.typeInfo;
    }
}
