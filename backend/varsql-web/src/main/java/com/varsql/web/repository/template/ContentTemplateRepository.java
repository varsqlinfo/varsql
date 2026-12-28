package com.varsql.web.repository.template;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.template.ContentTemplateEntity;

/** 메일 등으로 보내는 내용의 템플릿 */
@Repository
public interface ContentTemplateRepository extends JpaRepository<ContentTemplateEntity, String> {

	List<ContentTemplateEntity> findAllByOrderByTemplateIdAsc();
}
