package com.varsql.web.constants;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonValue;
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
	
	/**
	 * 데이터 마이그 타입  
	 * 
	 * @author ytkim
	 *
	 */
	@Getter
	enum TRANSFER_TYPE implements EnumCommon{
		INSERT("1")		// 무조건 등록.
		,INSERT_UPDATE("2") // 없으면 insert 있으면 update
		,DELETE_INSERT("3")// 삭제후 등록
		,CLEAR_INSERT("4");// 전체 삭제후 등록.
		
		private String code;
		
		private boolean enabled;

		TRANSFER_TYPE(String code) {
			this(code, true);
		}
		
		TRANSFER_TYPE(String code, boolean enabled) {
			this.code = code;
			this.enabled = enabled; 
		}
	}
	
	/**
	 * data select type
	 * 
	 * @author ytkim
	 *
	 */
	@Getter
	enum DATA_READ_TYPE implements EnumCommon{
		TABLE("table"), 
		SQL("sql"), 
		FILE("file", false), 
		OTHER("other", false);
		
		private String code;

		private boolean enabled;

		DATA_READ_TYPE(String type) {
			this(type, true);
		}
		
		DATA_READ_TYPE(String type, boolean enabled) {
			this.code = type;
			this.enabled = enabled;
		}
		
	}
	
	/**
	 * data transfer target 타입
	 * 
	 * @author ytkim
	 *
	 */
	@Getter
	enum DATA_WRITE_TYPE implements EnumCommon{
		TABLE("table"), 
		SQL("sql"), 
		FILE("file",false), 
		OTHER("other", false);
		
		private String code;

		private boolean enabled;

		DATA_WRITE_TYPE(String type) {
			this(type, true);
		}
		
		DATA_WRITE_TYPE(String type, boolean enabled) {
			this.code = type;
			this.enabled = enabled;
		}
	}
}
