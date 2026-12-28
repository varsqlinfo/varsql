package com.varsql.web.model.entity.otp;

import java.sql.Timestamp;
import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;

/** 사용자별 일회용 복구 코드(VTUSER_TOTP_RECOVERY). 원문은 저장하지 않고 단방향 해시만 둔다 */
@Getter
@Entity
@Table(name = TotpRecoveryEntity._TB_NAME)
public class TotpRecoveryEntity {
	public static final String _TB_NAME = "VTUSER_TOTP_RECOVERY";

	@Id
	@Column(name = "RECOVERY_ID")
	private String recoveryId;

	@Column(name = "USER_ID")
	private String userId;

	@Column(name = "CODE_HASH")
	private String codeHash;

	@Column(name = "REG_DT")
	private Timestamp regDt;

	@Column(name = "USED_DT")
	private Timestamp usedDt;

	protected TotpRecoveryEntity() {
	}

	public TotpRecoveryEntity(String recoveryId, String userId, String codeHash) {
		this.recoveryId = recoveryId;
		this.userId = userId;
		this.codeHash = codeHash;
		this.regDt = Timestamp.from(Instant.now());
	}

	public void markUsed(Timestamp now) {
		this.usedDt = now;
	}
}
