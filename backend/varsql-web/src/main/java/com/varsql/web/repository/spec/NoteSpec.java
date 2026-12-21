package com.varsql.web.repository.spec;

import jakarta.persistence.criteria.Join;

import org.springframework.data.jpa.domain.Specification;

import com.varsql.web.model.EntityFieldConstants;
import com.varsql.web.model.entity.app.NoteEntity;
import com.varsql.web.model.entity.app.NoteMappingUserEntity;

public class NoteSpec extends DefaultSpec {

	 // 신규 쪽지 보기.
    public static Specification<NoteEntity> userNoteList(String viewid) {
    	return Specification.where(recvUser(viewid, true)).and(delYn());
    }

    // 보낸 메시지 보기
    public static Specification<NoteEntity> sendMsg(String viewid ,String keyword) {
    	return Specification.where(sendMsgUser(viewid, keyword)).and(delYn());
    }

    //받은 메시지 보기.
    public static Specification<NoteEntity> recvMsg(String viewid ,String keyword) {
    	// 이전에는 받은 쪽지 검색어를 쓰지 않았다
    	return Specification.where(recvUser(viewid,  false)).and(delYn()).and(likeTitle(keyword));
    }

    public static Specification<NoteEntity> findUserReply(String parentNoteId) {
    	return Specification.where(delYn()).and(replyList(parentNoteId));
    }

	private static Specification<NoteEntity> replyList(String parentNoteId) {
		return (root, query, cb) -> {
    		return cb.equal(root.get(NoteEntity.PARENT_NOTE_ID) , parentNoteId);
    	};
	}

	private static Specification<NoteEntity> sendMsgUser(String viewid, String keyword) {
		return (root, query, cb) -> {
			query.orderBy(cb.asc(root.get(NoteEntity.REG_DT)));
    		return cb.and(
    			cb.equal(root.get(EntityFieldConstants.REG_ID) , viewid)
    			,likeTitle(keyword).toPredicate(root, query, cb)
	    	);
    	};
	}

	/**
	 * 제목 검색. 검색어가 없으면 조건을 두지 않는다
	 * (이전에는 검색어가 null 이면 '%null%' 로 검색해 보낸 쪽지가 보이지 않았다).
	 */
	private static Specification<NoteEntity> likeTitle(String keyword) {
		return (root, query, cb) -> {
			if(keyword == null || keyword.isBlank()) {
				return cb.conjunction();
			}
			return cb.like(root.get(NoteEntity.NOTE_TITLE), contains(keyword.trim()));
		};
	}

	// 받는 사용자 체크.
    private static Specification<NoteEntity> recvUser(String viewid , boolean viewCheckFlag) {
    	return (root, query, cb) -> {
    		Join<NoteEntity, NoteMappingUserEntity> join = root.join(NoteEntity.JOIN_RECV_LIST);

    		query.orderBy(cb.asc(root.get(NoteEntity.REG_DT)));

    		if(viewCheckFlag) {
    			return cb.and(
					cb.equal(join.get(NoteMappingUserEntity.RECV_ID), viewid)
					,cb.isNull(join.get(NoteMappingUserEntity.VIEW_DT))
		    	);
    		}else {
    			return cb.and(
					cb.equal(join.get(NoteMappingUserEntity.RECV_ID), viewid)
		    	);
    		}

    	};
    }

    private static Specification<NoteEntity> delYn() {
    	return (root, query, cb) -> {
    		return cb.isFalse(root.get(NoteEntity.DEL_YN));
    	};
	}
}