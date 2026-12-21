package com.varsql.web.repository.ai;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface AiModelRepository extends DefaultJpaRepository, JpaRepository<AiModelEntity, String>, JpaSpecificationExecutor<AiModelEntity> {

	long countByProviderId(String providerId);

	@Query("select max(m.sortOrder) from AiModelEntity m where m.providerId = :providerId")
	Integer findMaxSortOrder(@Param("providerId") String providerId);
}
