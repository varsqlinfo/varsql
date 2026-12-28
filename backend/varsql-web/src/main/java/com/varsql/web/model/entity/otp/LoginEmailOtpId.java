package com.varsql.web.model.entity.otp;

import java.io.Serializable;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.EqualsAndHashCode;
import lombok.Getter;

/** 이메일 코드 발급 이력의 키 : 로그인 요청 + 발급 순번 */
@Getter
@Embeddable
@EqualsAndHashCode
public class LoginEmailOtpId implements Serializable {
	private static final long serialVersionUID = 1L;

	@Column(name = "CHALLENGE_ID")
	private String challengeId;

	@Column(name = "ISSUE_VER")
	private int issueVersion;

	protected LoginEmailOtpId() {
	}

	public LoginEmailOtpId(String challengeId, int issueVersion) {
		this.challengeId = challengeId;
		this.issueVersion = issueVersion;
	}
}
