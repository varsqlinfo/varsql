package com.varsql.web.model.entity.ai;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.GenericGenerator;
import org.hibernate.annotations.Parameter;

import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.converter.BooleanToYnConverter;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * AI 모델(VTAI_MODEL). Provider 와는 PROVIDER_ID 값으로만 잇는다(DB 에 FK 없음).
 */
@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = AiModelEntity._TB_NAME)
public class AiModelEntity extends AbstractAuditorModel {

	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTAI_MODEL";

	/** MODEL_OPTIONS 를 비워 보냈을 때 넣는 값 */
	public final static String DEFAULT_MODEL_OPTIONS = "{}";

	@Id
	@GenericGenerator(name = "aiModelIdGenerator", strategy = "com.varsql.web.model.id.generator.AppUUIDGenerator", parameters = {
			@Parameter(name = "prefix", value = "") })
	@GeneratedValue(generator = "aiModelIdGenerator")
	@Column(name = "MODEL_ID")
	private String modelId;

	@Column(name = "PROVIDER_ID", updatable = false)
	private String providerId;

	@Column(name = "MODEL_CODE")
	private String modelCode;

	@Column(name = "MODEL_NAME")
	private String modelName;

	@Column(name = "DESCRIPTION")
	private String description;

	@Column(name = "ENABLED_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean enabledYn;

	@Column(name = "DEFAULT_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean defaultYn;

	@Column(name = "SQL_ENABLED_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean sqlEnabledYn;

	@Column(name = "SUPPORTS_STRUCTURED_OUTPUT_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean supportsStructuredOutputYn;

	@Column(name = "SORT_ORDER")
	private Integer sortOrder;

	@Column(name = "MAX_OUTPUT_TOKENS")
	private Integer maxOutputTokens;

	/** 모델 옵션(JSON 객체 문자열) */
	@Column(name = "MODEL_OPTIONS")
	private String modelOptions;

	@Column(name = "REQUEST_TIMEOUT_MS")
	private Integer requestTimeoutMs;

	@Builder
	public AiModelEntity(String modelId, String providerId, String modelCode, String modelName, String description,
			boolean enabledYn, boolean defaultYn, boolean sqlEnabledYn, boolean supportsStructuredOutputYn,
			Integer sortOrder, Integer maxOutputTokens, String modelOptions, Integer requestTimeoutMs) {
		this.modelId = modelId;
		this.providerId = providerId;
		this.modelCode = modelCode;
		this.modelName = modelName;
		this.description = description;
		this.enabledYn = enabledYn;
		this.defaultYn = defaultYn;
		this.sqlEnabledYn = sqlEnabledYn;
		this.supportsStructuredOutputYn = supportsStructuredOutputYn;
		this.sortOrder = sortOrder;
		this.maxOutputTokens = maxOutputTokens;
		this.modelOptions = modelOptions;
		this.requestTimeoutMs = requestTimeoutMs;
	}

	public final static String MODEL_ID = "modelId";
	public final static String PROVIDER_ID = "providerId";
	public final static String MODEL_CODE = "modelCode";
	public final static String MODEL_NAME = "modelName";
	public final static String ENABLED_YN = "enabledYn";
	public final static String DEFAULT_YN = "defaultYn";
	public final static String SORT_ORDER = "sortOrder";
}
