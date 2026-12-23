package com.varsql.web.dto.ai;

import java.time.LocalDateTime;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.model.entity.ai.AiPromptEntity;

import lombok.Getter;
import lombok.Setter;

/** AI 프롬프트 응답. 목록에는 contents 를 넣지 않는다 */
@Getter
@Setter
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AiPromptResponseDTO {
	private String promptId;
	private String promptName;
	private String description;
	private String promptType;
	private boolean useYn;
	/** 적용 대상. 둘 다 없으면 전체 */
	private String providerId;
	private String providerName;
	private String modelId;
	private String modelName;
	private Integer currentVersion;
	private Integer publishedVersion;
	/** 언어 → 내용(markdown) */
	private Map<String, String> contents;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime regDt;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime updDt;

	public static AiPromptResponseDTO of(AiPromptEntity entity, Map<String, String> contents) {
		AiPromptResponseDTO dto = new AiPromptResponseDTO();
		dto.promptId = entity.getPromptId();
		dto.promptName = entity.getPromptName();
		dto.description = entity.getDescription();
		dto.promptType = entity.getPromptType();
		dto.useYn = entity.isUseYn();
		dto.providerId = entity.getProviderId();
		dto.modelId = entity.getModelId();
		dto.currentVersion = entity.getCurrentVersion();
		dto.publishedVersion = entity.getPublishedVersion();
		dto.contents = contents;
		dto.regDt = entity.getRegDt();
		dto.updDt = entity.getUpdDt();
		return dto;
	}
}
