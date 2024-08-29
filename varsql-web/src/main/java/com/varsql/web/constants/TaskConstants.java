package com.varsql.web.constants;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.varsql.core.task.source.AbstractSourceReader;
import com.varsql.core.task.source.DBReader;
import com.varsql.core.task.target.AbstractTargetWriter;
import com.varsql.core.task.target.DBWriter;
import com.varsql.core.task.transfer.SourceVO;
import com.varsql.core.task.transfer.TargetVO;
import com.vartech.common.constants.EnumCommon;

import lombok.Getter;

/**
 * task 
 * 
 * @author ytkim
 *
 */
public interface TaskConstants{
	public String SQL_TYPE_NAME  = "SQL"; 
	public String TRANSFER_TYPE_NAME  = "TRANSFER"; 
	
	/**
	 * task type
	 * @author ytkim
	 *
	 */
	enum TYPE {
		SQL(SQL_TYPE_NAME)
		,TRANSFER(TRANSFER_TYPE_NAME);
		
		@JsonProperty
		private String typeName;
		
		@JsonProperty
		private String code; 

		TYPE(String name) {
			this.typeName = name;
			this.code = this.name();
		}

		public String getTypeName() {
			return typeName;
		}

		public String getCode() {
			return code;
		}
	}
	
	public static TYPE getComponentType(String type) {
		for(TYPE cmpType : TYPE.values()) {
			if(cmpType.getTypeName().equals(type)) {
				return cmpType;
			}
		}
		return null; 
	}
	
	
}
