package com.varsql.web.model.entity.board;

import java.util.ArrayList;
import java.util.List;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.TableGenerator;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.SQLRestriction;

import com.fasterxml.jackson.annotation.JsonIdentityInfo;
import com.fasterxml.jackson.annotation.ObjectIdGenerators;
import com.varsql.web.constants.VarsqlJpaConstants;
import com.varsql.web.model.base.AbstractAuditorModel;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@JsonIdentityInfo(generator = ObjectIdGenerators.PropertyGenerator.class, property="articleId")
@Table(name = BoardEntity._TB_NAME)
public class BoardEntity extends AbstractAuditorModel {

	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTBOARD";

	@Id
	@TableGenerator(
		name = "articleIdGenerator"
		,table= VarsqlJpaConstants.TABLE_SEQUENCE_NAME
		,pkColumnValue = _TB_NAME
		,allocationSize = 1
	)
	@GeneratedValue(strategy = GenerationType.TABLE, generator = "articleIdGenerator")
	@Column(name ="ARTICLE_ID", nullable = false)
	private long articleId;
	
	@Column(name = "BOARD_CODE")
	private String boardCode;

	@Column(name = "TITLE")
	private String title;

	@Column(name = "CONTENTS")
	private String contents;

	@Column(name = "COMMENT_CNT")
	private long commentCnt;

	@Column(name = "AUTHOR_NAME")
	private String authorName;

	@Column(name = "NOTICE_YN")
	private char noticeYn;

	/** 카테고리. 공통코드(codeKey articleCatg)의 하위 코드 CODE_ID. 없으면 null */
	@Column(name = "ARTICLE_CATG")
	private String articleCatg;
	
	@OneToMany(mappedBy = "article", fetch = FetchType.LAZY , cascade = {CascadeType.PERSIST, CascadeType.MERGE})
	@SQLRestriction("CONT_TYPE = 'board' ")	
	private List<BoardFileEntity> fileList = new ArrayList<>(); 

	@Builder
	public BoardEntity(String boardCode, long articleId, String title, String contents, long commentCnt,
			String authorName, char noticeYn, String articleCatg) {
		this.boardCode = boardCode;
		this.articleId = articleId;
		this.title = title;
		this.contents = contents;
		this.commentCnt = commentCnt;
		this.authorName = authorName;
		this.noticeYn = noticeYn;
		this.articleCatg = articleCatg;
	}
	
	public final static String BOARD_CODE = "boardCode";
	public final static String ARTICLE_ID = "articleId";
	public final static String TITLE = "title";
	public final static String CONTENTS = "contents";
	public final static String COMMENT_CNT = "commentCnt";
	public final static String AUTHOR_NAME = "authorName";
	public final static String NOTICE_YN = "noticeYn";
	public final static String ARTICLE_CATG = "articleCatg";
	
}