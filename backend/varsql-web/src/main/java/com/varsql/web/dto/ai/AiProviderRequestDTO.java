package com.varsql.web.dto.ai;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

/**
 * AI Provider 저장 요청. 길이 제한은 VTAI_PROVIDER 컬럼 정의를 따른다.
 */
@Getter
@Setter
@NoArgsConstructor
@ToString(exclude = "apiKey")
public class AiProviderRequestDTO {

	/** 비어 있으면 새로 만든다 */
	private String providerId;

	@NotBlank
	@Size(max = 50)
	@Pattern(regexp = "^[A-Za-z0-9_-]*$")
	private String providerCode;

	@NotBlank
	@Size(max = 100)
	private String providerName;

	@Size(max = 500)
	private String apiBaseUrl;

	/**
	 * API Key(평문). 암호화해서 저장하고 응답으로 돌려주지 않는다.
	 * 암호화하면 길어지므로 컬럼(2000)보다 짧게 받는다.
	 */
	@Size(max = 1000)
	private String apiKey;

	/** 수정할 때 API Key 를 바꿀지(true 이고 값이 비면 지운다). 새로 만들 때는 받은 값을 그대로 저장한다 */
	private boolean apiKeyChange;

	@Size(max = 50)
	private String apiVersion;

	private boolean enabledYn = true;

	@Min(0)
	private Integer sortOrder;

	@Size(max = 1000)
	private String description;
}
