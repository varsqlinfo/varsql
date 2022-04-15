package com.varsql.core.common.beans;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class Mail {

	private String from;

	private String to;

	private String cc;

	private String bcc;

	private String subject;

	private String content;

	private String contentType;

	@Builder
	public Mail(String from, String to, String cc, String bcc, String subject, String content, String contentType) {
		this.from = from;
	}
	
	public String getContentType() {
		if(this.contentType == null) {
			return "text/plain";
		}
		return this.contentType;
	}
	
}
