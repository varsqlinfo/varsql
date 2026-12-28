package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;

/**
 * 사용자별 로그인 추가 인증(OTP) 정책(VTUSER_OTP_POLICY). USER_ID 는 사용자의 VIEWID 다.
 * 행이 없는 사용자는 OTP 필수이고 인증 앱만 쓸 수 있다(전역 설정 varsql.login.otp.enabled 가 켜져 있을 때).
 */
@Getter
@Entity
@Table(name = OtpPolicyEntity._TB_NAME)
public class OtpPolicyEntity {
	public static final String _TB_NAME = "VTUSER_OTP_POLICY";

	@Id
	@Column(name = "USER_ID")
	private String userId;

	@Column(name = "OTP_REQUIRED_YN")
	private String otpRequiredYn;

	@Column(name = "TOTP_ALLOWED_YN")
	private String totpAllowedYn = "Y";

	@Column(name = "EMAIL_ALLOWED_YN")
	private String emailAllowedYn = "N";

	/** 이메일 코드로 로그인에 성공해 소유를 확인한 주소 */
	@Column(name = "VERIFIED_EMAIL")
	private String verifiedEmail;

	@Column(name = "EMAIL_VERIFIED_DT")
	private Timestamp emailVerifiedDt;

	@Column(name = "UPD_ID")
	private String updId;

	@Column(name = "UPD_DT")
	private Timestamp updDt;

	protected OtpPolicyEntity() {
	}

	/** 기본 정책 : OTP 필수, 인증 앱 허용, 이메일 코드 허용 안 함 */
	public OtpPolicyEntity(String userId, String actor) {
		this.userId = userId;
		this.otpRequiredYn = "Y";
		markUpdated(actor);
	}

	public boolean isOtpRequired() {
		return !"N".equals(otpRequiredYn);
	}

	public boolean isTotpAllowed() {
		return totpAllowedYn == null || "Y".equals(totpAllowedYn);
	}

	public boolean isEmailAllowed() {
		return "Y".equals(emailAllowedYn);
	}

	/** 필수 여부와 허용 수단을 바꾼다 */
	public void change(boolean required, boolean totpAllowed, boolean emailAllowed, String actor) {
		otpRequiredYn = required ? "Y" : "N";
		totpAllowedYn = totpAllowed ? "Y" : "N";
		emailAllowedYn = emailAllowed ? "Y" : "N";
		markUpdated(actor);
	}

	/** 이메일 코드로 로그인에 성공한 주소를 소유 확인한 주소로 남긴다 */
	public void verifyEmail(String email, Timestamp now, String actor) {
		if (email != null && email.equals(verifiedEmail)) return;
		verifiedEmail = email;
		emailVerifiedDt = now;
		markUpdated(actor);
	}

	/** 이메일 소유 확인 기록을 지운다(주소 변경, 초기화). 필수 여부와 허용 수단은 그대로 둔다 */
	public void clearEmailVerification(String actor) {
		if (verifiedEmail == null && emailVerifiedDt == null) return;
		verifiedEmail = null;
		emailVerifiedDt = null;
		markUpdated(actor);
	}

	private void markUpdated(String actor) {
		updId = actor;
		updDt = Timestamp.from(Instant.now());
	}
}
