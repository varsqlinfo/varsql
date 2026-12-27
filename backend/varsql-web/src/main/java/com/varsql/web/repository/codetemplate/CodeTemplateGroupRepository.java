package com.varsql.web.repository.codetemplate;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.codetemplate.CodeTemplateGroupEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface CodeTemplateGroupRepository extends DefaultJpaRepository, JpaRepository<CodeTemplateGroupEntity, String> {

	/** 공통(SYSTEM) 메뉴 */
	List<CodeTemplateGroupEntity> findByScopeTypeOrderBySortOrder(String scopeType);

	/** 접속별(DB) 메뉴 */
	List<CodeTemplateGroupEntity> findByScopeTypeAndVconnidOrderBySortOrder(String scopeType, String vconnid);

	/** 개인(USER) 메뉴 */
	List<CodeTemplateGroupEntity> findByScopeTypeAndVconnidAndViewidOrderBySortOrder(String scopeType, String vconnid, String viewid);
}
