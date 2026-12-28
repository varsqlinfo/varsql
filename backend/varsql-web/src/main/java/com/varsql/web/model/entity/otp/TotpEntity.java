package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;

import org.hibernate.annotations.DynamicUpdate;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * 사용자별 인증 앱(TOTP) 비밀키(VTUSER_TOTP). 활성 키 하나와 등록 · 교체 대기 키 하나를 둔다.
 * 비밀키는 암호문으로만 저장한다.
 */
@Entity
@DynamicUpdate
@Table(name = TotpEntity._TB_NAME)
public class TotpEntity {
	public static final String _TB_NAME = "VTUSER_TOTP";

	@Id
	@Column(name = "USER_ID")
	private String userId;

	@Column(name = "SECRET_ENC")
	private String secretEnc;

	@Column(name = "KEY_VERSION")
	private String keyVersion;

	@Column(name = "ACTIVATED_DT")
	private Timestamp activatedDt;

	@Column(name = "LAST_USED_STEP")
	private Long lastUsedStep;

	@Column(name = "PENDING_SECRET_ENC")
	private String pendingSecretEnc;

	@Column(name = "PENDING_KEY_VERSION")
	private String pendingKeyVersion;

	@Column(name = "PENDING_EXPIRES_DT")
	private Timestamp pendingExpiresDt;

	@Column(name = "UPD_DT")
	private Timestamp updDt;

	protected TotpEntity() {
	}

	public TotpEntity(String userId, String encryptedSecret, String keyVersion, Timestamp expiresAt, Timestamp updatedAt) {
		this.userId = userId;
		stageEnrollment(encryptedSecret, keyVersion, expiresAt, updatedAt);
	}

	/** 대기 키를 둔다. 새 앱의 코드가 확인되기 전까지 활성 키와 마지막 사용 구간은 그대로다 */
	public void stageEnrollment(String encryptedSecret, String keyVersion, Timestamp expiresAt, Timestamp updatedAt) {
		pendingSecretEnc = encryptedSecret;
		pendingKeyVersion = keyVersion;
		pendingExpiresDt = expiresAt;
		updDt = updatedAt;
	}

	/** 활성 비밀키의 암호문. 등록을 마치기 전에는 null */
	public String getActiveSecret() {
		return secretEnc;
	}

	public Timestamp getActivatedDt() {
		return activatedDt;
	}

	/** 키 버전이 같고 더 새로운 시간 구간일 때만 사용 처리한다(같은 코드를 두 번 쓰지 못한다) */
	public boolean markStepUsed(long step, String expectedKeyVersion, Timestamp now) {
		if (!expectedKeyVersion.equals(keyVersion) || (lastUsedStep != null && lastUsedStep >= step)) return false;
		lastUsedStep = step;
		updDt = now;
		return true;
	}

	/** 기한이 남은 대기 키의 암호문. 없으면 null */
	public String findPendingSecret(String expectedKeyVersion, Timestamp now) {
		if (!expectedKeyVersion.equals(pendingKeyVersion) || pendingExpiresDt == null || !pendingExpiresDt.after(now)) {
			return null;
		}
		return pendingSecretEnc;
	}

	/** 기한이 지난 대기 키를 지운다(이전 QR 코드를 쓰지 못한다) */
	public void clearExpiredEnrollment(Timestamp now) {
		if (pendingExpiresDt != null && !pendingExpiresDt.after(now)) {
			clearPendingEnrollment(now);
		}
	}

	/** 대기 키를 활성 키로 바꾸고 처음 사용한 시간 구간을 남긴다 */
	public void activatePendingEnrollment(long step, Timestamp now) {
		secretEnc = pendingSecretEnc;
		keyVersion = pendingKeyVersion;
		activatedDt = now;
		lastUsedStep = step;
		clearPendingEnrollment(now);
	}

	private void clearPendingEnrollment(Timestamp now) {
		pendingSecretEnc = null;
		pendingKeyVersion = null;
		pendingExpiresDt = null;
		updDt = now;
	}
}
