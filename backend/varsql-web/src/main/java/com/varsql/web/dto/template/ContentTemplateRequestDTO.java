package com.varsql.web.dto.template;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 내용 템플릿 등록 · 수정 요청 */
@Getter
@Setter
public class ContentTemplateRequestDTO {
	/** 새로 등록하는 템플릿 ID 형식 : 영문, 숫자, _, - */
	public static final String TEMPLATE_ID_PATTERN = "^[A-Za-z0-9_-]+$";

	@NotBlank
	@Size(max = 512)
	private String templateId;

	@NotBlank
	@Size(max = 255)
	private String templateName;

	/** TEXT, HTML */
	@NotBlank
	@Size(max = 13)
	private String templateType;

	private String templateCont;

	@Size(max = 2000)
	private String templateDesc;

	@Size(max = 512)
	private String sendUser;

	@Size(max = 1000)
	private String sendSubject;

	/** Y, N */
	@Size(max = 1)
	private String useYn = "Y";
}
