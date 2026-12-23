package com.varsql.web.repository.ai;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.ai.AiPromptEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface AiPromptRepository extends DefaultJpaRepository, JpaRepository<AiPromptEntity, String> {

	List<AiPromptEntity> findByPromptType(String promptType);

	List<AiPromptEntity> findByPromptTypeAndUseYn(String promptType, boolean useYn);
}
