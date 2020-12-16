package com.varsql.web.dto.file;

import lombok.Getter;
import lombok.Setter;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: FileImportResult.java
* @DESC		: 
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2019. 4. 9. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Getter
@Setter
public class FileImportResult {
	private String fileName;
	
	private String message;
	
	private int resultCount;
	
	private int resultCode;
	
}
