package com.varsql.web.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import com.varsql.web.dto.valid.ValidPassword;

import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class PasswordRequestDTO {
	
	private String viewid;
	
	// 현재 비밀번호(비어 있으면 비교 전에 거부한다)
	@NotBlank
	@Size(max=500)
	private String currPw;
	
	@NotBlank
	@Size(max=500)
	@ValidPassword
	private String upw;
	
	@NotBlank
	@Size(max=500)
	private String confirmUpw;

}