package com.varsql.web.repository.scheduler;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.scheduler.JobScheduleEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface JobScheduleEntityRepository extends DefaultJpaRepository, JpaRepository<JobScheduleEntity, String>, JpaSpecificationExecutor<JobScheduleEntity> {
	
	Page<JobScheduleEntity> findByJobNameContaining(String jobName, Pageable convertSearchInfoToPage);

	JobScheduleEntity findByJobUid(String jobUid);
	
}
