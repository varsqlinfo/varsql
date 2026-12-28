package com.varsql.web.model.entity.template;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.converter.BooleanToYnConverter;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 메일 등으로 보내는 내용의 템플릿(VTCONTENT_TEMPLATE).
 * 제목과 본문에 ${이름} 으로 값을 넣는다. 지금은 OTP 메일(otpEmailSend)이 쓴다.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@DynamicUpdate
@Table(name = ContentTemplateEntity._TB_NAME)
public class ContentTemplateEntity extends AbstractAuditorModel {
	private static final long serialVersionUID = 1L;

	public static final String _TB_NAME = "VTCONTENT_TEMPLATE";

	@Id
	@Column(name = "TEMPLATE_ID")
	private String templateId;

	@Column(name = "TEMPLATE_NAME")
	private String templateName;

	/** TEXT(글), HTML */
	@Column(name = "TEMPLATE_TYPE")
	private String templateType;

	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "TEMPLATE_CONT")
	private String templateCont;

	@Column(name = "TEMPLATE_DESC")
	private String templateDesc;

	/** 보내는 사람 주소. 비우면 메일 설정의 보내는 사람 */
	@Column(name = "SEND_USER")
	private String sendUser;

	@Column(name = "SEND_SUBJECT")
	private String sendSubject;

	@Column(name = "USE_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean useYn = true;
}
