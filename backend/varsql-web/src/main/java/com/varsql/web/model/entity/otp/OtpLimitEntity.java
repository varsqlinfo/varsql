package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;

/**
 * 계정별 추가 인증 실패 · 메일 발송 제한(VTUSER_OTP_LIMIT).
 * 5회 연속 실패하면 5분 동안 막고, 메일은 60초에 한 번 · 10분에 3번까지 보낸다.
 */
@Getter
@Entity
@Table(name = OtpLimitEntity._TB_NAME)
public class OtpLimitEntity {
	public static final String _TB_NAME = "VTUSER_OTP_LIMIT";

	@Id
	@Column(name = "USER_ID")
	private String userId;

	@Column(name = "FAIL_COUNT")
	private int failCount;

	@Column(name = "LOCKED_UNTIL")
	private Timestamp lockedUntil;

	@Column(name = "SEND_WINDOW_DT")
	private Timestamp sendWindowDt;

	@Column(name = "SEND_COUNT")
	private int sendCount;

	@Column(name = "LAST_SEND_DT")
	private Timestamp lastSendDt;

	@Column(name = "UPD_DT")
	private Timestamp updDt;

	protected OtpLimitEntity() {
	}

	public OtpLimitEntity(String userId, Timestamp now) {
		this.userId = userId;
		this.updDt = now;
	}

	public void recordSendAttempt(Timestamp now, Timestamp windowStart, int count) {
		lastSendDt = now;
		sendWindowDt = windowStart;
		sendCount = count;
		updDt = now;
	}

	public void recordFailure(int count, Timestamp lockedUntil, Timestamp now) {
		this.failCount = count;
		this.lockedUntil = lockedUntil;
		this.updDt = now;
	}
}
