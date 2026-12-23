package com.varsql.web.model.entity.user;

import java.io.Serializable;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

import org.springframework.data.annotation.Immutable;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.varsql.web.constants.SecurityConstants;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@Immutable
@Entity
@Table(name = RegInfoEntity._TB_NAME)
public class RegInfoEntity implements Serializable{
	
	private static final long serialVersionUID = 9083643697661453334L;

	public final static String _TB_NAME= UserEntity._TB_NAME;

	@Id
	@Column(name ="VIEWID")
	@JsonIgnore
	private String viewid;

	@Column(name ="`UID`")
	private String uid;
	
	@Column(name ="UNAME")
	private String uname;

	@Column(name ="ORG_NM")
	private String orgNm;

	@Column(name ="DEPT_NM")
	private String deptNm;
	
	@Transient
	@JsonProperty
	private String viewName;
	
	
	public final static String VIEWID="viewid";

	public final static String UID="uid";

	public final static String UNAME="uname";

	public final static String ORG_NM="orgNm";

	public final static String DEPT_NM="deptNm";
	
	public String getViewName() {
		return String.format("%s/%s", this.uid , this.uname);
	}
	
	public static RegInfoEntity ofNullable(RegInfoEntity entity, String uid) {
        if (entity != null) {
            return entity;
        }

        RegInfoEntity defaultEntity = new RegInfoEntity();
        defaultEntity.setUid(uid);
        defaultEntity.setUname(SecurityConstants.SYSTEM_ID.equals(uid)?"SYSTEM":"Unknown");
        defaultEntity.setOrgNm("");
        defaultEntity.setDeptNm("");

        return defaultEntity;
    }
}
