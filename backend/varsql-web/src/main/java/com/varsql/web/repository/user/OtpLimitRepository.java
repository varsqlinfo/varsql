package com.varsql.web.repository.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.OtpLimitEntity;

/** 추가 인증 실패 횟수와 메일 발송 제한을 관리한다 */
@Repository
public interface OtpLimitRepository extends JpaRepository<OtpLimitEntity, String> {
}
