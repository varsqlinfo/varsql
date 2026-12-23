package com.varsql.web.dto.ai;

import java.time.LocalDateTime;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.model.entity.ai.AiPromptVersionEntity;

import lombok.Getter;
import lombok.Setter;

/** AI 프롬프트 버전 응답. 목록에는 contents 를 넣지 않는다 */
@Getter
@Setter
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AiPromptVersionResponseDTO {
	private String promptId;
	private Integer version;
	private String versionAction;
	private String regId;
	private String publishedId;
	/** 지금 게시된 버전인지 */
	private boolean published;
	/** 마지막으로 저장한 버전인지 */
	private boolean current;
	private Map<String, String> contents;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime regDt;

	@JsonFormat(shape = JsonFormat.Shape.STRING, pattern = VarsqlConstants.TIMESTAMP_FORMAT)
	private LocalDateTime publishedDt;

	public static AiPromptVersionResponseDTO of(AiPromptVersionEntity entity, Integer currentVersion, Integer publishedVersion, Map<String, String> contents) {
		AiPromptVersionResponseDTO dto = new AiPromptVersionResponseDTO();
		dto.promptId = entity.getPromptId();
		dto.version = entity.getVersion();
		dto.versionAction = entity.getVersionAction();
		dto.regId = entity.getRegId();
		dto.regDt = entity.getRegDt();
		dto.publishedId = entity.getPublishedId();
		dto.publishedDt = entity.getPublishedDt();
		dto.published = entity.getVersion().equals(publishedVersion);
		dto.current = entity.getVersion().equals(currentVersion);
		dto.contents = contents;
		return dto;
	}
}
