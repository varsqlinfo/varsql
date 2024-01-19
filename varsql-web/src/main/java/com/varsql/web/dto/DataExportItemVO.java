package com.varsql.web.dto;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;
import lombok.ToString;

/**
 * export object info
* 
* @fileName	: DataExportItemVO.java
* @author	: ytkim
 */
@Getter
@Setter
@ToString
@Builder
public class DataExportItemVO {
	
	private String name;
	
	private String condition;
	
	
}
