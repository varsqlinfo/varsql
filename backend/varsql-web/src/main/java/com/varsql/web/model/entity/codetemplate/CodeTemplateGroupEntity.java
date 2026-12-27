package com.varsql.web.model.entity.codetemplate;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.varsql.web.model.base.AbstractAuditorModel;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 코드 생성 템플릿의 메뉴(VTCODE_TEMPLATE_GROUP). 객체 메뉴의 "사용자 템플릿" 아래 한 묶음이다.
 * 범위(SCOPE_TYPE) : SYSTEM(모든 사용자), DB(그 접속을 쓰는 사용자), USER(그 접속의 그 사용자)
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = CodeTemplateGroupEntity._TB_NAME)
public class CodeTemplateGroupEntity extends AbstractAuditorModel {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTCODE_TEMPLATE_GROUP";

	/** 서비스에서 만든다(UUID 32 자) */
	@Id
	@Column(name = "GROUP_ID")
	private String groupId;

	/** SYSTEM, DB, USER */
	@Column(name = "SCOPE_TYPE")
	private String scopeType;

	/** DB / USER 범위의 접속. SYSTEM 은 null */
	@Column(name = "VCONNID")
	private String vconnid;

	/** USER 범위의 사용자. SYSTEM / DB 는 null */
	@Column(name = "VIEWID")
	private String viewid;

	@Column(name = "GROUP_NAME")
	private String groupName;

	@Column(name = "SORT_ORDER")
	private Integer sortOrder;

	/** 화면이 모르는 속성(json). 없으면 null */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "EXTRA_INFO")
	private String extraInfo;
}
