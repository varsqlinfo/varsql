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

/** 코드 생성 템플릿(VTCODE_TEMPLATE). 메뉴(VTCODE_TEMPLATE_GROUP) 아래의 하위 메뉴 하나다 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = CodeTemplateEntity._TB_NAME)
public class CodeTemplateEntity extends AbstractAuditorModel {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTCODE_TEMPLATE";

	/** 서비스에서 만든다(UUID 32 자) */
	@Id
	@Column(name = "TEMPLATE_ID")
	private String templateId;

	@Column(name = "GROUP_ID")
	private String groupId;

	@Column(name = "TEMPLATE_NAME")
	private String templateName;

	/** editor(편집기에 넣기), dialog(결과 창) */
	@Column(name = "VIEW_MODE")
	private String viewMode;

	/** 템플릿 본문(JEXL) */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "TEMPLATE_CONT")
	private String templateCont;

	/** 화면이 모르는 속성(json). 없으면 null */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "EXTRA_INFO")
	private String extraInfo;

	@Column(name = "SORT_ORDER")
	private Integer sortOrder;
}
