package com.varsql.web.repository.user;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.LoginEmailOtpEntity;
import com.varsql.web.model.entity.otp.LoginEmailOtpId;

/** 이메일 코드의 발급 순번과 발송 상태 */
@Repository
public interface LoginEmailOtpRepository extends JpaRepository<LoginEmailOtpEntity, LoginEmailOtpId> {

	Optional<LoginEmailOtpEntity> findFirstByIdChallengeIdOrderByIdIssueVersionDesc(String challengeId);

	/** 사용자의 로그인 요청에 딸린 발급 이력을 지운다(초기화) */
	@Modifying
	@Query("delete from LoginEmailOtpEntity e where e.id.challengeId in (select c.challengeId from LoginChallengeEntity c where c.userId = :userId)")
	void deleteByUserId(@Param("userId") String userId);
}
