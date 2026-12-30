package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.BoardMgmtService;
import com.varsql.web.app.manager.service.ManagerCommonServiceImpl;
import com.varsql.web.app.user.controller.BoardController;
import com.varsql.web.dto.board.BoardCommentRequestDTO;
import com.varsql.web.dto.board.BoardRequestDTO;
import com.varsql.web.dto.board.BoardResponseDTO;
import com.varsql.web.exception.BoardInvalidException;
import com.varsql.web.util.MarkdownXssUtils;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

/**
 * DB 게시판 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/boards/{boardCode}). boardCode 는 DB(vconnid).
 * 관리 대상 DB 의 게시판만 다룬다(관리자는 전체). 이전에는 boardCode 파라미터만 바꾸면 다른 DB 게시판도 조회됐다.
 */
@RestController
@RequestMapping("/api/manager/boards/{boardCode}/articles")
public class BoardMgmtController {

	private final BoardMgmtService boardMgmtService;

	private final ManagerCommonServiceImpl managerCommonServiceImpl;

	public BoardMgmtController(BoardMgmtService boardMgmtService, ManagerCommonServiceImpl managerCommonServiceImpl) {
		this.boardMgmtService = boardMgmtService;
		this.managerCommonServiceImpl = managerCommonServiceImpl;
	}

	/** 관리 대상 DB 의 게시판인지 확인 */
	private void checkManageBoard(String boardCode) {
		boolean manageable = managerCommonServiceImpl.selectdbList().stream().anyMatch(item -> boardCode.equals(item.getVconnid()));
		if(!manageable) {
			throw new BoardInvalidException(String.format("Board invalid request userViewId : %s , boardCode : %s", SecurityUtil.userViewId(), boardCode));
		}
	}

	private void checkArticle(String boardCode, long articleId) {
		checkManageBoard(boardCode);
		boardMgmtService.checkBoardArticle(boardCode, articleId);
	}

	@GetMapping
	public ResponseResult<?> list(@PathVariable("boardCode") String boardCode, HttpServletRequest req) throws Exception {
		checkManageBoard(boardCode);
		return boardMgmtService.list(boardCode, HttpUtils.getSearchParameter(req), req.getParameter("articleCatg"));
	}

	/** 고를 수 있는 카테고리(공통코드 articleCatg 의 하위 코드) */
	@GetMapping("/categories")
	public ResponseResult<?> categories(@PathVariable("boardCode") String boardCode) {
		checkManageBoard(boardCode);
		return boardMgmtService.categories();
	}

	/** 글 등록(multipart). 파라미터: title, contents, noticeYn, file */
	@PostMapping
	public ResponseResult<?> save(@PathVariable("boardCode") String boardCode, @Valid BoardRequestDTO boardRequestDTO, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		checkManageBoard(boardCode);
		boardRequestDTO.setBoardCode(boardCode);
		return boardMgmtService.saveBoardInfo(boardRequestDTO);
	}

	/** 글 수정(multipart, 작성자만) */
	@PostMapping("/{articleId}")
	public ResponseResult<?> update(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId
			, @Valid BoardRequestDTO boardRequestDTO, BindingResult result) throws Exception {
		checkArticle(boardCode, articleId);
		return save(boardCode, boardRequestDTO, result);
	}

	@GetMapping("/{articleId}")
	public ResponseResult<?> view(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId) throws Exception {
		checkManageBoard(boardCode);
		BoardResponseDTO dto = boardMgmtService.viewBoardInfo(boardCode, articleId);
		dto.setContents(MarkdownXssUtils.sanitizeAndSerializeHTML(dto.getContents()));
		return ResponseResult.item(dto);
	}

	@GetMapping("/{articleId}/contents")
	public ResponseResult<?> contents(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId) throws Exception {
		checkManageBoard(boardCode);
		return ResponseResult.item(boardMgmtService.viewBoardInfo(boardCode, articleId));
	}

	@DeleteMapping("/{articleId}")
	public ResponseResult<?> delete(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId) throws Exception {
		checkArticle(boardCode, articleId);
		return boardMgmtService.deleteBoardInfo(boardCode, articleId);
	}

	@GetMapping("/{articleId}/comments")
	public ResponseResult<?> commentList(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId, HttpServletRequest req) throws Exception {
		checkArticle(boardCode, articleId);
		return boardMgmtService.commentList(boardCode, articleId, HttpUtils.getSearchParameter(req));
	}

	@PostMapping("/{articleId}/comments")
	public ResponseResult<?> commentSave(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId
			, @Valid BoardCommentRequestDTO boardCommentRequestDTO, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		checkArticle(boardCode, articleId);
		boardCommentRequestDTO.setBoardCode(boardCode);
		boardCommentRequestDTO.setArticleId(articleId);
		return boardMgmtService.commentSave(articleId, boardCommentRequestDTO);
	}

	@DeleteMapping("/{articleId}/comments/{commentId}")
	public ResponseResult<?> commentDelete(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId
			, @PathVariable("commentId") long commentId) throws Exception {
		checkArticle(boardCode, articleId);
		return boardMgmtService.commentDelete(articleId, commentId);
	}

	@GetMapping("/{articleId}/files/{fileId}")
	public void fileDownload(@PathVariable("boardCode") String boardCode, @PathVariable("articleId") long articleId
			, @PathVariable("fileId") long fileId
			, @RequestParam(value = "downFileName", required = false) String downFileName
			, HttpServletRequest req, HttpServletResponse res) throws Exception {
		checkArticle(boardCode, articleId);
		BoardController.writeBoardFiles(boardMgmtService.findFileList(articleId, fileId), downFileName, req, res);
	}
}
