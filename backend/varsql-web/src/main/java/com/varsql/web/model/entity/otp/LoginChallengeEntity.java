package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;

/**
 * 비밀번호를 확인한 뒤 만드는 로그인 대기 요청(VTLOGIN_CHALLENGE). 10분 동안 유효하다.
 * 코드 원문과 세션 ID 는 저장하지 않는다(세션은 해시로만 묶는다).
 */
@Getter
@Entity
@Table(name = LoginChallengeEntity._TB_NAME)
public class LoginChallengeEntity {
	public static final String _TB_NAME = "VTLOGIN_CHALLENGE";

	public static final String PENDING = "PENDING";
	public static final String USED = "USED";
	public static final String CANCELLED = "CANCELLED";

	@Id
	@Column(name = "CHALLENGE_ID")
	private String challengeId;

	@Column(name = "USER_ID")
	private String userId;

	@Column(name = "SESSION_BIND_HASH")
	private String sessionHash;

	@Column(name = "PASSWORD_OK_DT")
	private Timestamp passwordOkDt;

	@Column(name = "EXPIRES_DT")
	private Timestamp expiresDt;

	@Column(name = "STATUS")
	private String status;

	/** 성공한 수단 : TOTP, EMAIL, RECOVERY */
	@Column(name = "VERIFIED_METHOD")
	private String verifiedMethod;

	@Column(name = "USED_DT")
	private Timestamp usedDt;

	/** 지금 유효한 이메일 코드의 발급 순번. 메일 서버가 받아 준 뒤에 넣는다 */
	@Column(name = "ACTIVE_MAIL_VER")
	private Integer activeMailVersion;

	protected LoginChallengeEntity() {
	}

	public LoginChallengeEntity(String challengeId, String userId, String sessionHash, Timestamp passwordOkDt, Timestamp expiresDt) {
		this.challengeId = challengeId;
		this.userId = userId;
		this.sessionHash = sessionHash;
		this.passwordOkDt = passwordOkDt;
		this.expiresDt = expiresDt;
		this.status = PENDING;
	}

	public void setActiveMailVersion(Integer version) {
		this.activeMailVersion = version;
	}

	/** 대기 중일 때만 한 번 사용 처리한다 */
	public boolean markUsed(String method, Timestamp now) {
		if (!PENDING.equals(status)) return false;
		status = USED;
		verifiedMethod = method;
		usedDt = now;
		return true;
	}
}
