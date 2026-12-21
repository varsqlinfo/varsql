package com.varsql.web.dto.ai;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.model.entity.ai.AiModelEntity;

import lombok.Getter;
import lombok.Setter;

/**
 * AI Model 응답
 */
@Getter
@Setter
public class AiModelResponseDTO {

	private String modelId;
	private String providerId;
	/** 목록에서 보여 줄 Provider 이름(지워진 Provider 면 null) */
	private String providerName;
	private String modelCode;
	private String modelName;
	private String description;
	private boolean enabledYn;
	private boolean defaultYn;
	private boolean sqlEnabledYn;
	private boolean supportsStructuredOutputYn;
	private Integer sortOrder;
	private Integer maxOutputTokens;
	private String modelOptions;
	private Integer requestTimeoutMs;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime regDt;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime updDt;

	public static AiModelResponseDTO of(AiModelEntity entity, String providerName) {
		AiModelResponseDTO dto = new AiModelResponseDTO();
		dto.setModelId(entity.getModelId());
		dto.setProviderId(entity.getProviderId());
		dto.setProviderName(providerName);
		dto.setModelCode(entity.getModelCode());
		dto.setModelName(entity.getModelName());
		dto.setDescription(entity.getDescription());
		dto.setEnabledYn(entity.isEnabledYn());
		dto.setDefaultYn(entity.isDefaultYn());
		dto.setSqlEnabledYn(entity.isSqlEnabledYn());
		dto.setSupportsStructuredOutputYn(entity.isSupportsStructuredOutputYn());
		dto.setSortOrder(entity.getSortOrder());
		dto.setMaxOutputTokens(entity.getMaxOutputTokens());
		dto.setModelOptions(entity.getModelOptions());
		dto.setRequestTimeoutMs(entity.getRequestTimeoutMs());
		dto.setRegDt(entity.getRegDt());
		dto.setUpdDt(entity.getUpdDt());
		return dto;
	}
}
