package com.varsql.web.repository.spec;

import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;

import org.springframework.data.jpa.domain.Specification;

import com.varsql.web.model.entity.board.BoardEntity;
import com.daracl.common.app.beans.SearchParameter;

public class BoardSpec extends DefaultSpec {

	public static Specification<BoardEntity> boardSearch(String boardCode, SearchParameter param) {
		return boardSearch(boardCode, param, null);
	}

	/** articleCatg : 이 카테고리의 글만(비우면 전체) */
	public static Specification<BoardEntity> boardSearch(String boardCode, SearchParameter param, String articleCatg) {
		
		return (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			
			if(!"all".equals(boardCode)) {
				predicates.add(cb.equal(root.get(BoardEntity.BOARD_CODE), boardCode));
			}
			
			if(articleCatg != null && !articleCatg.trim().isEmpty()) {
				predicates.add(cb.equal(root.get(BoardEntity.ARTICLE_CATG), articleCatg.trim()));
			}

			titleOrContents(predicates, root, cb, param);
						
			return cb.and(predicates.toArray(new Predicate[0]));
		};
	}	
	/**
	 * @method  : titleOrContents
	 * @desc : title or contents search
	 * @author   : ytkim
	 * @param predicates 
	 * @date   : 2020. 4. 27. 
	 * @param root
	 * @param cb
	 * @param param
	 * @return
	 */
	private static void titleOrContents(List<Predicate> predicates, Root<?> root, CriteriaBuilder cb, SearchParameter param) {
		String keyword = param.getKeyword();
		
		if(keyword != null && !"".equals(keyword)) {
			predicates.add(cb.or(
				cb.like(root.get(BoardEntity.TITLE), contains(keyword)),
				cb.like(root.get(BoardEntity.CONTENTS), contains(keyword))
			));
		}
	}
	
	

}