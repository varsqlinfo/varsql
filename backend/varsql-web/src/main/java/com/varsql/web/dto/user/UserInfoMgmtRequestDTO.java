package com.varsql.web.dto.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 매니저 / 관리자가 사용자 관리 화면에서 고치는 사용자 정보.
 * 아이디, 비밀번호, 권한, 승인 / 차단 상태는 여기서 바꾸지 않는다(각각의 기능이 따로 있다).
 */
@Getter
@Setter
@NoArgsConstructor
public class UserInfoMgmtRequestDTO {

	@NotBlank
	@Size(max = 250)
	private String uname;

	@Email
	@NotBlank
	@Size(max = 250)
	private String uemail;

	@Size(max = 250)
	private String orgNm;

	@Size(max = 250)
	private String deptNm;

	@Size(max = 2000)
	private String description;
}
