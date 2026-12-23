package com.varsql.web.model.id;

import java.io.Serializable;

import lombok.AllArgsConstructor;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** AI 프롬프트 버전(VTAI_PROMPT_VERSION)의 키 */
@Setter
@Getter
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(of = { "promptId", "version" })
public class AiPromptVersionID implements Serializable {
	private static final long serialVersionUID = 1L;

	private String promptId;

	private Integer version;
}
