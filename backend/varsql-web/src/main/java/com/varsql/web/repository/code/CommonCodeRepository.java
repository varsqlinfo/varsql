package com.varsql.web.repository.code;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.code.CommonCodeEntity;

/** 공통코드 */
@Repository
public interface CommonCodeRepository extends JpaRepository<CommonCodeEntity, String> {

	List<CommonCodeEntity> findAllByOrderByGrpCodeIdAscSortOrderAscCodeAsc();

	List<CommonCodeEntity> findAllByGrpCodeIdOrderBySortOrderAscCodeAsc(String grpCodeId);

	boolean existsByGrpCodeId(String grpCodeId);

	CommonCodeEntity findByCodeKey(String codeKey);

	CommonCodeEntity findByGrpCodeIdAndCode(String grpCodeId, String code);
}
