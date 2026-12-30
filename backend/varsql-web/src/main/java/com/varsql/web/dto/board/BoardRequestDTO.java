package com.varsql.web.dto.board;

import java.util.List;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import org.springframework.web.multipart.MultipartFile;

import com.varsql.web.model.entity.board.BoardEntity;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.ToString;

@ToString
@Getter
@Setter
@NoArgsConstructor
public class BoardRequestDTO {

	private String boardCode;
	private long articleId;

	@NotEmpty
	@Size(max=250)
	private String title;

	private String contents;
	private long commentCnt;
	private String authorName;
	private char noticeYn;

	/** 카테고리(공통코드 articleCatg 의 하위 코드 CODE_ID). 비우면 카테고리 없음 */
	@Size(max=32)
	private String articleCatg;

	private String removeFileIds;

	private List<MultipartFile> file;

	public BoardEntity toEntity() {
		return BoardEntity.builder()
				.boardCode(boardCode)
				.articleId(articleId)
				.title(title)
				.contents(contents)
				.commentCnt(0)
				.noticeYn('Y'==noticeYn?'Y':'N')
				.articleCatg(articleCatg == null || articleCatg.trim().isEmpty() ? null : articleCatg.trim())
				.build();
	}
}