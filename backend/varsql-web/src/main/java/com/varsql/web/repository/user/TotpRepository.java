package com.varsql.web.repository.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.TotpEntity;

/** 인증 앱 등록과 TOTP 사용 구간을 관리한다 */
@Repository
public interface TotpRepository extends JpaRepository<TotpEntity, String> {
}
