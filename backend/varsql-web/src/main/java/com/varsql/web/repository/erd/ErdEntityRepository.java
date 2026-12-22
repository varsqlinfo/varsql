package com.varsql.web.repository.erd;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.erd.ErdEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface ErdEntityRepository extends DefaultJpaRepository, JpaRepository<ErdEntity, String> {
	ErdEntity findByVconnid(String vconnid);
}
