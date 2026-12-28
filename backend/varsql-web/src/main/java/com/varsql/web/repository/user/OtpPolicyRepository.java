package com.varsql.web.repository.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.OtpPolicyEntity;

/** 사용자별 OTP 정책을 조회하고 저장한다 */
@Repository
public interface OtpPolicyRepository extends JpaRepository<OtpPolicyEntity, String> {

	/** 정책에 "사용 안 함"이 적힌 사용자만 OTP 를 건너뛴다(행이 없으면 필수) */
	default boolean isOtpRequired(String userId) {
		return findById(userId).map(OtpPolicyEntity::isOtpRequired).orElse(true);
	}
}
