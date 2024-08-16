package com.varsql.web.constants;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonValue;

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
	enum TRANSPER_TYPE{
		INSERT("1")		// 무조건 등록.
		,INSERT_UPDATE("2") // 없으면 insert 있으면 update
		,DELETE_INSERT("3")// 삭제후 등록
		,CLEAR_INSERT("4");// 전체 삭제후 등록.
		
		
		@JsonValue
		private String type;
		
		private String code; 

		TRANSPER_TYPE(String type) {
			this.type = type;
			this.code = this.name();
		}
		
		/**
		 * code list
		 * @return
		 */
		public static List<Map> toList(){
			return Arrays.stream(values())
			.map(item -> {
				return new HashMap() {{
					put("name", item.getCode());
					put("value", item.getType());
				}};
			})
            .collect(Collectors.toList());
		}
		
	}
}
