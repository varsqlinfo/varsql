package com.varsql.core.db.meta;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;

@Getter
@AllArgsConstructor
@Builder
public class DBVersionInfo {
	private String version;
	private String mapperVersion;
	
	private int major;
	private int minor;
	private int patch;
	
}
