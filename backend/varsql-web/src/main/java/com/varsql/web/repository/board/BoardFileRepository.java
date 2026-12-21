package com.varsql.web.repository.board;

import java.util.List;

import jakarta.transaction.Transactional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.varsql.web.model.entity.board.BoardEntity;
import com.varsql.web.model.entity.board.BoardFileEntity;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface BoardFileRepository extends DefaultJpaRepository, JpaRepository<BoardFileEntity, Long> {

	BoardFileEntity findByArticleAndFileId(BoardEntity article, long fileId);

	List<BoardFileEntity> findAllByArticleAndFileId(BoardEntity article, long fileId);

	@Transactional
	@Modifying
	@Query("delete from BoardFileEntity a where a.fileId in :ids")
	void deleteByIdInQuery(@Param("ids") List<Long> ids);

	// 글 / 댓글(contId)에 속한 첨부만 지운다. deleteByIdInQuery 는 다른 글의 첨부 id 도 지울 수 있다.
	@Modifying
	@Query("delete from BoardFileEntity a where a.fileId in :ids and a.contId = :contId")
	void deleteByIdInAndContIdQuery(@Param("ids") List<Long> ids, @Param("contId") long contId);
	
	@Transactional
	@Modifying
	void deleteByContId(long id);
	
	@Transactional
	@Modifying
	@Query("delete from BoardFileEntity a where a.contId in (select commentId from BoardCommentEntity a where a.articleId = :id)")
	void deleteAllCommnetFileQuery(@Param("id") long id);
	
	@Transactional
	@Modifying
	@Query("delete from BoardFileEntity a where a.contId = :id")
	void deleteByContIdQuery(@Param("id")long articleId);
	
}
