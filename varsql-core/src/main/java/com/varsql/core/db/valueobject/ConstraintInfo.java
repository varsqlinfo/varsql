package com.varsql.core.db.valueobject;

import org.apache.ibatis.type.Alias;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Builder
@Alias("constraintInfo")
public class ConstraintInfo {
	private int seq;
	private String constraintName;
	private String type;
	private String columnName;
	private String sortOrder;
	
	// 참조 테이블
	private String referencedTableName;
	// 참보 컬럼
	private String referencedColumnName;
	
	
}
