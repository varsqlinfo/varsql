package com.varsql.web.dto.db;

import jakarta.persistence.Transient;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import com.varsql.web.dto.valid.ValidUrlDirectYn;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.model.entity.db.DBTypeDriverProviderEntity;
import com.varsql.web.util.ConvertUtils;
import com.daracl.common.utils.StringUtils;

import lombok.Getter;
import lombok.Setter;

/**
 *
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: Vtconnection.java
* @DESC		: 커넥션 정보.
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 2. 19. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Getter
@Setter
@ValidUrlDirectYn
public class DBConnectionRequestDTO{
	@Size(max=5)
	private String vconnid;

	@NotEmpty
	@Size(max=250)
	private String vname;

	@Size(max=45)
	private String vserverip;

	@NotNull
	@Min(value=-1)
	@Max(value=65535)
	private int vport;

	@Size(max=250)
	private String vdatabasename;

	@Size(max=250)
	private String vurl;

	@NotEmpty
	@Size(max=100)
	private String vdriver;

	@Size(max=100)
	private String vid;

	@Transient
	@Size(max=500)
	private String vpw;

	@Size(max=500)
	private String confirmPw;

	@Size(max=1)
	private String urlDirectYn;

	private String vdbversion;

	private String userId;

	private String poolInit;

	private String vdbschema;

	@NotEmpty
	@Size(max=1)
	private String useYn;

	@NotEmpty
	@Size(max=1)
	private String basetableYn;

	@NotEmpty
	@Size(max=1)
	private String lazyloadYn;

	/** 읽기 전용(Y / N). 보내지 않으면 수정할 때는 기존 값, 새로 만들 때는 N */
	@Size(max=1)
	private String onlySelectYn;

	@NotEmpty
	@Size(max=1)
	private String schemaViewYn;

	@NotNull
	@Min(value=-1)
	@Max(value=1000)
	private int maxActive;

	@NotNull
	@Min(value=-1)
	@Max(value=1000)
	private int minIdle;

	@NotNull
	@Min(value=-1)
	@Max(value=1000000)
	private int timeout;

	@NotNull
	@Min(value=-1)
	@Max(value=100000000)
	private long exportcount;

	@NotNull
	@Min(value=-1)
	@Max(value=100000000)
	private long maxSelectCount;

	@NotEmpty
	@Size(max=1)
	private String useColumnLabel;
	
	@NotEmpty
	@Size(max=1)
	private String testWhileIdle;
	
	@Size(max=1)
	private String enableConnectionPool;

	private boolean passwordChange;

	public void setPasswordChange(String passwordChange) {
		this.passwordChange = Boolean.parseBoolean(passwordChange);
	}

	public DBConnectionEntity toEntity() {
		return DBConnectionEntity.builder()
				.vconnid(vconnid)
				.vname(vname)
				.vserverip(vserverip)
				.vport(vport)
				.vdatabasename(vdatabasename)
				.vurl(StringUtils.trim(vurl) )
				.dbTypeDriverProvider(DBTypeDriverProviderEntity.builder().driverProviderId(vdriver).build())
				.vid(vid)
				.vpw(vpw)
				.urlDirectYn(urlDirectYn)
				.vdbversion(vdbversion)
				.vdbschema(vdbschema)
				.useYn(useYn)
				.basetableYn(basetableYn)
				.schemaViewYn(schemaViewYn)
				.lazyloadYn(lazyloadYn)
				.onlySelectYn(onlySelectYn)
				.maxActive(maxActive)
				.minIdle(minIdle)
				.timeout(timeout)
				.exportcount(exportcount)
				.maxSelectCount(maxSelectCount)
				.useColumnLabel(useColumnLabel)
				.testWhileIdle(testWhileIdle)
				.enableConnectionPool(enableConnectionPool)
				.build();
	}
}