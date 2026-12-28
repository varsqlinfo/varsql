package com.varsql.web.repository.user;

import java.sql.Timestamp;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.LoginChallengeEntity;

/** 로그인 대기 요청의 조회와 상태 전환 */
@Repository
public interface LoginChallengeRepository extends JpaRepository<LoginChallengeEntity, String> {

	@Modifying
	@Query("delete from LoginChallengeEntity c where c.userId = :userId")
	void deleteByUserId(@Param("userId") String userId);

	/** 같은 브라우저 세션에서 만든, 아직 쓰지 않았고 기한이 남은 요청만 찾는다 */
	Optional<LoginChallengeEntity> findByChallengeIdAndUserIdAndSessionHashAndStatusAndExpiresDtAfter(
			String challengeId, String userId, String sessionHash, String status, Timestamp now);

	/** 앞의 대기 요청과 기한이 지난 요청을 취소한다 */
	@Modifying
	@Query("""
			update LoginChallengeEntity c set c.status = 'CANCELLED'
			where c.userId = :userId and c.status = 'PENDING'
			and (c.challengeId = :challengeId or c.expiresDt <= :now)
			""")
	void cancelChallenges(@Param("userId") String userId, @Param("challengeId") String challengeId, @Param("now") Timestamp now);
}
