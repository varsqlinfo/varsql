package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;

/**
 * 로그인 요청별 이메일 코드 발급 · 재전송 이력(VTLOGIN_EMAIL_OTP).
 * 코드 원문은 저장하지 않고 요청 ID · 순번 · 코드의 HMAC 만 둔다.
 */
@Getter
@Entity
@Table(name = LoginEmailOtpEntity._TB_NAME)
public class LoginEmailOtpEntity {
	public static final String _TB_NAME = "VTLOGIN_EMAIL_OTP";

	public static final String SENT = "SENT";
	public static final String FAILED = "FAILED";

	@EmbeddedId
	private LoginEmailOtpId id;

	@Column(name = "CODE_MAC")
	private String codeMac;

	@Column(name = "MAC_KEY_ID")
	private String macKeyId;

	/** PENDING / SENT / FAILED */
	@Column(name = "SEND_STATUS")
	private String sendStatus;

	@Column(name = "ISSUED_DT")
	private Timestamp issuedDt;

	@Column(name = "SENT_DT")
	private Timestamp sentDt;

	@Column(name = "EXPIRES_DT")
	private Timestamp expiresDt;

	protected LoginEmailOtpEntity() {
	}

	public LoginEmailOtpEntity(String challengeId, int issueVersion, String codeMac, String macKeyId, Timestamp expiresDt) {
		this.id = new LoginEmailOtpId(challengeId, issueVersion);
		this.codeMac = codeMac;
		this.macKeyId = macKeyId;
		this.sendStatus = "PENDING";
		this.issuedDt = Timestamp.from(Instant.now());
		this.expiresDt = expiresDt;
	}

	public int getIssueVersion() {
		return id.getIssueVersion();
	}

	public void recordSendResult(String status, Timestamp sentAt) {
		this.sendStatus = status;
		this.sentDt = sentAt;
	}

	/** 발송에 성공했고 기한이 남은 코드인지 */
	public boolean isUsable(String expectedKeyId, Timestamp now) {
		return SENT.equals(sendStatus) && expectedKeyId.equals(macKeyId) && expiresDt != null && expiresDt.after(now);
	}
}
