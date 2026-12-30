package com.varsql.web.dto.code;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 공통코드 등록 · 수정 요청 */
@Getter
@Setter
public class CommonCodeRequestDTO {

	/** 상위 코드의 CODE_ID. 비우면 최상위(ROOT). 등록할 때만 쓴다 */
	@Size(max = 32)
	private String grpCodeId;

	@NotBlank
	@Size(max = 64)
	private String code;

	@Size(max = 255)
	private String codeName;

	/** 코드 식별명. 비우면 CODE_ID 를 넣는다 */
	@Size(max = 32)
	private String codeKey;

	@Size(max = 2000)
	private String codeDesc;

	@Size(max = 50)
	private String dataShort1;

	@Size(max = 50)
	private String dataShort2;

	@Size(max = 50)
	private String dataShort3;

	@Size(max = 255)
	private String dataMid1;

	@Size(max = 255)
	private String dataMid2;

	@Size(max = 255)
	private String dataMid3;

	@Size(max = 2000)
	private String dataLong1;

	@Size(max = 2000)
	private String dataLong2;

	@Size(max = 2000)
	private String dataLong3;

	/** Y, N */
	@Size(max = 1)
	private String useYn = "Y";
}
