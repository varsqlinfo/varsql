package com.varsql.core.task.transfer;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.task.TaskConstants.DATA_READ_TYPE;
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
	
	private String source;
	
	private String readParameter;
	
	private Object typeInfo;
	
	private ProgressInfo progressInfo;
	
	public void setReadType(String selectType) {
		this.readType = EnumCommon.getValueOf(DATA_READ_TYPE.class, selectType);
	}
	
	@SuppressWarnings("unchecked")
	public <T> T getTypeInfo() {
        return (T)this.typeInfo;
    }
}
