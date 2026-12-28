package com.varsql.web.repository.user;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.otp.TotpRecoveryEntity;

/** 사용자의 쓰지 않은 복구 코드를 조회하고, 초기화 · 재발급할 때 기존 코드를 모두 지운다 */
@Repository
public interface TotpRecoveryRepository extends JpaRepository<TotpRecoveryEntity, String> {

	List<TotpRecoveryEntity> findByUserIdAndUsedDtIsNull(String userId);

	long countByUserIdAndUsedDtIsNull(String userId);

	@Modifying
	@Query("delete from TotpRecoveryEntity r where r.userId = :userId")
	void deleteByUserId(@Param("userId") String userId);
}
