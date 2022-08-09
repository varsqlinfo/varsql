package com.varsql.web.repository.app;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.app.SchedulerHistoryEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface SchedulerHistoryEntityRepository extends DefaultJpaRepository, JpaRepository<SchedulerHistoryEntity, String>, JpaSpecificationExecutor<SchedulerHistoryEntity> {
	
	public SchedulerHistoryEntity findByHistSeq(long histSeq);
	
}
