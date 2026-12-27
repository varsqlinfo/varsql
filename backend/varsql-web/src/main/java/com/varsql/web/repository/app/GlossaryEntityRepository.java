package com.varsql.web.repository.app;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.app.GlossaryEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface GlossaryEntityRepository extends DefaultJpaRepository, JpaRepository<GlossaryEntity, Long>, JpaSpecificationExecutor<GlossaryEntity>  {
	public void deleteByWordIdx(Long wordIdx);

	/** 용어가 같은 것들(엑셀 올리기에서 있는 용어를 찾는다) */
	public java.util.List<GlossaryEntity> findByWordIn(java.util.Collection<String> words);
}
