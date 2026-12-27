package com.varsql.web.repository.codetemplate;

import java.util.Collection;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.codetemplate.CodeTemplateEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface CodeTemplateRepository extends DefaultJpaRepository, JpaRepository<CodeTemplateEntity, String> {

	List<CodeTemplateEntity> findByGroupIdInOrderBySortOrder(Collection<String> groupIds);
}
