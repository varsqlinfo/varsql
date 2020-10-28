package com.varsql.web.dto.websocket;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

/**
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: MessageDTO.java
* @DESC		: web socket message
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 10. 19. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Getter
@Setter
public class MessageDTO{
	
	private String type; 
	private String message; 
	
	@Builder
	public MessageDTO(String type, String message) {
		this.type = type;
		this.message = message;
	}
}