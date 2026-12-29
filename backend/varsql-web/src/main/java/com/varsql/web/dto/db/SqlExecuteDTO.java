package com.varsql.web.dto.db;

import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.web.util.SecurityUtil;

/**
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: SqlExecuteDTO.java
* @DESC		: Sql execute dto
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2019. 11. 1. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class SqlExecuteDTO extends SqlStatementInfo{
	
	private String conuid;
	
	private String exportObjectName;

	/** 실행한 사용자(viewid). 로그인 정보에서만 넣는다 */
	private String ownerViewId;
	
	public void setConuid(String conuid) {
		this.conuid = conuid; 
		setDatabaseInfo(SecurityUtil.loginInfo().getDatabaseInfo().get(conuid));
		this.ownerViewId = SecurityUtil.userViewId();
	}

	@Override
	public String getOwner() {
		return ownerViewId;
	}

	/** 요청 파라미터(owner)로는 바꿀 수 없다. 주인은 로그인 사용자다 */
	@Override
	public void setOwner(String owner) {
		// 무시
	}

	public String getExportObjectName() {
		return exportObjectName;
	}

	public void setExportObjectName(String exportObjectName) {
		this.exportObjectName = exportObjectName;
	}
}
