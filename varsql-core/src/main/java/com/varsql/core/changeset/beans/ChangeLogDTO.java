package com.varsql.core.changeset.beans;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Builder
public class ChangeLogDTO {
	private String id; 

	private String type; 

	private String version; 

	private String hash; 

	private String appliedDt; 

	private String description; 

	private String applySql; 

	private String revertSql; 

	private String state; 

	private String sqlLog; 
}
