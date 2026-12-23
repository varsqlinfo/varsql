package com.varsql.web.model.entity.ai;

import java.io.Serializable;
import java.time.LocalDateTime;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.varsql.web.model.id.AiPromptVersionID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * AI 프롬프트 버전(VTAI_PROMPT_VERSION). 저장할 때마다 한 줄씩 쌓고 지우지 않는다(프롬프트를 지울 때만 함께 지운다).
 */
@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@IdClass(AiPromptVersionID.class)
@Table(name = AiPromptVersionEntity._TB_NAME)
public class AiPromptVersionEntity implements Serializable {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTAI_PROMPT_VERSION";

	/** 버전을 만든 동작 */
	public final static String ACTION_CREATE = "CREATE";
	public final static String ACTION_SAVE = "SAVE";
	public final static String ACTION_RESTORE = "RESTORE";

	@Id
	@Column(name = "PROMPT_ID")
	private String promptId;

	@Id
	@Column(name = "VERSION")
	private Integer version;

	@Column(name = "VERSION_ACTION")
	private String versionAction;

	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "PROMPT_CONFIG")
	private String promptConfig;

	@Column(name = "REG_ID", updatable = false)
	private String regId;

	@Column(name = "REG_DT", updatable = false)
	private LocalDateTime regDt;

	@Column(name = "PUBLISHED_ID")
	private String publishedId;

	@Column(name = "PUBLISHED_DT")
	private LocalDateTime publishedDt;
}
