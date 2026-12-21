package com.varsql.web.dto.ai;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * AI Model 저장 요청. 길이 제한은 VTAI_MODEL 컬럼 정의를 따른다.
 */
@Getter
@Setter
@NoArgsConstructor
public class AiModelRequestDTO {

	/** 비어 있으면 새로 만든다 */
	private String modelId;

	/** 소속 Provider. 수정할 때는 바꾸지 않는다 */
	@NotBlank
	@Size(max = 36)
	private String providerId;

	/** 모델 코드(API 를 부를 때 쓰는 모델명). 공백은 쓸 수 없다 */
	@NotBlank
	@Size(max = 100)
	@Pattern(regexp = "^\\S*$")
	private String modelCode;

	@NotBlank
	@Size(max = 150)
	private String modelName;

	@Size(max = 1000)
	private String description;

	private boolean enabledYn = true;

	private boolean defaultYn;

	private boolean sqlEnabledYn;

	private boolean supportsStructuredOutputYn;

	@Min(0)
	private Integer sortOrder;

	@Min(1)
	private Integer maxOutputTokens;

	/** 모델 옵션(JSON 객체). 비어 있으면 {} 로 저장한다 */
	@Size(max = 2000)
	private String modelOptions;

	@Min(1)
	private Integer requestTimeoutMs;
}
