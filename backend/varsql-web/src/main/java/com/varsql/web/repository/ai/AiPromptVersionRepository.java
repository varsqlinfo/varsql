package com.varsql.web.repository.ai;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.ai.AiPromptVersionEntity;
import com.varsql.web.model.id.AiPromptVersionID;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface AiPromptVersionRepository extends DefaultJpaRepository, JpaRepository<AiPromptVersionEntity, AiPromptVersionID> {

	List<AiPromptVersionEntity> findByPromptIdOrderByVersionDesc(String promptId);

	void deleteByPromptId(String promptId);
}
