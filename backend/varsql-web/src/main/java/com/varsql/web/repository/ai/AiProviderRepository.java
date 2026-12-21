package com.varsql.web.repository.ai;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface AiProviderRepository extends DefaultJpaRepository, JpaRepository<AiProviderEntity, String>, JpaSpecificationExecutor<AiProviderEntity> {

	@Query("select max(p.sortOrder) from AiProviderEntity p")
	Integer findMaxSortOrder();
}
