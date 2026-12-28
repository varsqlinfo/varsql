package com.varsql.web.repository.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.DefaultJpaRepository;

import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

@Repository
public interface UserRepository extends DefaultJpaRepository, JpaRepository<UserEntity, String>, JpaSpecificationExecutor<UserEntity> {
	
	UserEntity findByUemail(String uemail);
	
	UserEntity findByUid(String uname);
	
	UserEntity findByViewid(String viewId);

	/** 사용자 행을 잠그고 읽는다(같은 사용자의 OTP 상태 변경을 한 번에 하나씩 처리한다) */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select u from UserEntity u where u.viewid = :viewid")
	UserEntity findForUpdateByViewid(@Param("viewid") String viewid);

	long countByUid(String uid);
	long countByUemail(String email);

	/** 다른 사용자가 쓰는 메일인지(사용자 정보 수정의 중복 검사) */
	long countByUemailAndViewidNot(String uemail, String viewid);
	
}