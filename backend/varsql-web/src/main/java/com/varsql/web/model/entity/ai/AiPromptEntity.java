package com.varsql.web.model.entity.ai;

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
 * AI 프롬프트(VTAI_PROMPT). SQL 생성 때 모델에게 보내는 글을 종류별로 둔다.
 * PROMPT_CONFIG 는 마지막으로 저장한 내용이고, 실제로 쓰는 것은 PUBLISHED_VERSION 의 버전(VTAI_PROMPT_VERSION)이다.
 */
@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = AiPromptEntity._TB_NAME)
public class AiPromptEntity extends AbstractAuditorModel {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTAI_PROMPT";

	/** 서비스에서 만든다(UUID 32 자) */
	@Id
	@Column(name = "PROMPT_ID")
	private String promptId;

	@Column(name = "PROMPT_NAME")
	private String promptName;

	@Column(name = "DESCRIPTION")
	private String description;

	/** common, select, insert, update, delete, ddl */
	@Column(name = "PROMPT_TYPE", updatable = false)
	private String promptType;

	/** 종류 + 적용 대상(Provider / 모델)마다 하나만 Y */
	@Column(name = "USE_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean useYn;

	/** 이 Provider 의 모델로 요청할 때만 쓴다. null 이면 전체 */
	@Column(name = "PROVIDER_ID")
	private String providerId;

	/** 이 모델로 요청할 때만 쓴다(PROVIDER_ID 는 모델의 Provider). null 이면 Provider 전체 */
	@Column(name = "MODEL_ID")
	private String modelId;

	@Column(name = "CURRENT_VERSION")
	private Integer currentVersion;

	/** 0 : 게시 안 함 */
	@Column(name = "PUBLISHED_VERSION")
	private Integer publishedVersion;

	/** json : {"contents":{"ko":"...","en":"..."}} */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "PROMPT_CONFIG")
	private String promptConfig;
}
