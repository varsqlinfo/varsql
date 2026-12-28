package com.varsql.web.dto.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class UserModReqeustDTO{
	
	@NotBlank
	@Size(max=250)
	private String uname;

	/** 보내지 않으면 바꾸지 않는다. 보내면 형식과 중복을 검사한다 */
	@Email
	@Size(max=250)
	private String uemail;

	@Size(max=250)
	private String orgNm;

	@Size(max=250)
	private String deptNm;
	
	@Size(max=20)
	private String mobileNo;
	
	@Size(max=20)
	private String telNo;
	
	@Size(max=20)
	private String empNo;
	
	@Size(max=5)
	private String lang;

	@Size(max=2000)
	private String description;

}
