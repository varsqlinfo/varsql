package com.varsql.web.repository.ai;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.ai.AiChatMessageEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface AiChatMessageRepository extends DefaultJpaRepository, JpaRepository<AiChatMessageEntity, String> {

	/** 최신 메시지부터 */
	@Query("select m from AiChatMessageEntity m where m.viewid = :viewid and m.vconnid = :vconnid order by m.regDt desc, m.messageId desc")
	List<AiChatMessageEntity> findLatest(@Param("viewid") String viewid, @Param("vconnid") String vconnid, Pageable pageable);

	/** 기준 메시지보다 이전 메시지(최신부터) */
	@Query("select m from AiChatMessageEntity m where m.viewid = :viewid and m.vconnid = :vconnid"
			+ " and (m.regDt < :regDt or (m.regDt = :regDt and m.messageId < :messageId)) order by m.regDt desc, m.messageId desc")
	List<AiChatMessageEntity> findOlder(@Param("viewid") String viewid, @Param("vconnid") String vconnid, @Param("regDt") LocalDateTime regDt,
			@Param("messageId") String messageId, Pageable pageable);

	@Modifying
	@Query("delete from AiChatMessageEntity m where m.viewid = :viewid and m.vconnid = :vconnid")
	int deleteRoom(@Param("viewid") String viewid, @Param("vconnid") String vconnid);
}
