package com.varsql.web.repository.app;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.app.NoteEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface NoteEntityRepository extends DefaultJpaRepository, JpaRepository<NoteEntity, String>, JpaSpecificationExecutor<NoteEntity>  {
	
	public NoteEntity findByNoteId(String noteId);
	
	@Modifying
	// 보낸 사람(regId) 본인의 쪽지만 삭제 표시한다(이전에는 다른 사용자의 쪽지 id 도 삭제 표시됨)
	@Query("update NoteEntity set delYn = true where noteId in :noteIds and regId = :regId")
	void saveAllMsgDelYn(@Param("noteIds") String[] noteIds, @Param("regId") String regId);
	
	
}
