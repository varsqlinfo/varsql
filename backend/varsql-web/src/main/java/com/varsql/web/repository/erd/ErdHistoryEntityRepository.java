package com.varsql.web.repository.erd;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.erd.ErdHistoryEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface ErdHistoryEntityRepository extends DefaultJpaRepository, JpaRepository<ErdHistoryEntity, Long> {
	Page<ErdHistoryEntity> findByVconnid(String vconnid, Pageable pageable);

	ErdHistoryEntity findByVconnidAndHistSeq(String vconnid, long histSeq);
}
