package com.varsql.web.dto.ai;

import java.time.LocalDateTime;

import org.apache.commons.lang3.StringUtils;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.model.entity.ai.AiProviderEntity;

import lombok.Getter;
import lombok.Setter;

/**
 * AI Provider 응답. API Key 는 저장 여부만 알려 준다.
 */
@Getter
@Setter
public class AiProviderResponseDTO {

	private String providerId;
	private String providerCode;
	private String providerName;
	private String apiBaseUrl;
	private boolean apiKeySaved;
	private String apiVersion;
	private boolean enabledYn;
	private Integer sortOrder;
	private String description;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime regDt;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime updDt;

	public static AiProviderResponseDTO of(AiProviderEntity entity) {
		AiProviderResponseDTO dto = new AiProviderResponseDTO();
		dto.setProviderId(entity.getProviderId());
		dto.setProviderCode(entity.getProviderCode());
		dto.setProviderName(entity.getProviderName());
		dto.setApiBaseUrl(entity.getApiBaseUrl());
		dto.setApiKeySaved(!StringUtils.isBlank(entity.getApiKey()));
		dto.setApiVersion(entity.getApiVersion());
		dto.setEnabledYn(entity.isEnabledYn());
		dto.setSortOrder(entity.getSortOrder());
		dto.setDescription(entity.getDescription());
		dto.setRegDt(entity.getRegDt());
		dto.setUpdDt(entity.getUpdDt());
		return dto;
	}
}
