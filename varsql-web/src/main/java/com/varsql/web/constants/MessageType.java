package com.varsql.web.constants;

public enum MessageType{
	NOTE("note");
	
	private String messageType;
	
	MessageType(String msgType) {
		this.messageType = msgType;
	}

	public String getMessageType() {
		return messageType;
	}
	
	
}