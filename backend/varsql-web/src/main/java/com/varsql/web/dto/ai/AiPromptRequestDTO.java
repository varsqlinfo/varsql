package com.varsql.web.dto.ai;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/**
 * AI 프롬프트 저장 요청. 길이 제한은 VTAI_PROMPT 컬럼 정의를 따른다.
 */
@Getter
@Setter
public class AiPromptRequestDTO {

	/** 비어 있으면 새로 만든다 */
	@Size(max = 32)
	private String promptId;

	@NotBlank
	@Size(max = 255)
	private String promptName;

	@Size(max = 2000)
	private String description;

	/** common, select, insert, update, delete, ddl. 수정할 때는 바꾸지 않는다 */
	@NotBlank
	@Size(max = 10)
	private String promptType;

	private boolean useYn = true;

	/** 이 Provider 의 모델로 요청할 때만 쓴다. 비우면 전체 */
	@Size(max = 36)
	private String providerId;

	/** 이 모델로 요청할 때만 쓴다(Provider 는 모델의 것으로 맞춘다). 비우면 Provider 전체 */
	@Size(max = 36)
	private String modelId;

	/** 언어별 내용(json 객체 문자열) : {"ko":"...","en":"...","ja":"...","zh":"..."} */
	@NotBlank
	private String contents;

	/** 저장한 버전을 바로 게시한다 */
	private boolean publish;
}
