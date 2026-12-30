package com.varsql.web.app.user.controller;

import java.util.List;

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
import com.varsql.web.app.user.service.BoardService;
import com.varsql.web.dto.board.BoardCommentRequestDTO;
import com.varsql.web.dto.board.BoardRequestDTO;
import com.varsql.web.dto.board.BoardResponseDTO;
import com.varsql.web.model.entity.FileBaseEntity;
import com.varsql.web.model.entity.board.BoardFileEntity;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.MarkdownXssUtils;
import com.varsql.web.util.VarsqlUtils;

/**
 * DB 게시판 REST API (사용자).
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/board).
 * 게시판 코드는 기존과 같이 DB(vconnid)이며, conuid 권한 검사(DatabaseAuthInterceptor)가 넣어 준 vconnid 를 쓴다.
 * 댓글 / 첨부 기능은 글이 이 게시판의 글인지 먼저 확인한다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/board/articles")
public class BoardController {

	private final BoardService boardService;

	public BoardController(BoardService boardService) {
		this.boardService = boardService;
	}

	/** 글 목록. 검색 파라미터: searchValue, page, pageSize, articleCatg(카테고리) */
	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return boardService.list(VarsqlUtils.getVonnid(req), HttpUtils.getSearchParameter(req), req.getParameter("articleCatg"));
	}

	/** 고를 수 있는 카테고리(공통코드 articleCatg 의 하위 코드) */
	@GetMapping("/categories")
	public ResponseResult<?> categories() {
		return boardService.categories();
	}

	/** 글 등록(multipart). 파라미터: title, contents, file */
	@PostMapping
	public ResponseResult<?> save(@Valid BoardRequestDTO boardRequestDTO, BindingResult result, HttpServletRequest req) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		boardRequestDTO.setBoardCode(VarsqlUtils.getVonnid(req));
		return boardService.saveBoardInfo(boardRequestDTO);
	}

	/** 글 수정(multipart, 작성자만). 파라미터: title, contents, file, removeFileIds */
	@PostMapping("/{articleId}")
	public ResponseResult<?> update(@PathVariable("articleId") long articleId, @Valid BoardRequestDTO boardRequestDTO, BindingResult result, HttpServletRequest req) throws Exception {
		boardService.checkBoardArticle(VarsqlUtils.getVonnid(req), articleId);
		return save(boardRequestDTO, result, req);
	}

	/** 글 보기(내용은 XSS 정리한 html) */
	@GetMapping("/{articleId}")
	public ResponseResult<?> view(@PathVariable("articleId") long articleId, HttpServletRequest req) throws Exception {
		BoardResponseDTO dto = boardService.viewBoardInfo(VarsqlUtils.getVonnid(req), articleId);
		dto.setContents(MarkdownXssUtils.sanitizeAndSerializeHTML(dto.getContents()));
		return ResponseResult.item(dto);
	}

	/** 수정 화면용 원문(markdown) */
	@GetMapping("/{articleId}/contents")
	public ResponseResult<?> contents(@PathVariable("articleId") long articleId, HttpServletRequest req) throws Exception {
		return ResponseResult.item(boardService.viewBoardInfo(VarsqlUtils.getVonnid(req), articleId));
	}

	/** 글 삭제(작성자만) */
	@DeleteMapping("/{articleId}")
	public ResponseResult<?> delete(@PathVariable("articleId") long articleId, HttpServletRequest req) throws Exception {
		boardService.checkBoardArticle(VarsqlUtils.getVonnid(req), articleId);
		return boardService.deleteBoardInfo(VarsqlUtils.getVonnid(req), articleId);
	}

	/** 댓글 목록 */
	@GetMapping("/{articleId}/comments")
	public ResponseResult<?> commentList(@PathVariable("articleId") long articleId, HttpServletRequest req) throws Exception {
		boardService.checkBoardArticle(VarsqlUtils.getVonnid(req), articleId);
		return boardService.commentList(VarsqlUtils.getVonnid(req), articleId, HttpUtils.getSearchParameter(req));
	}

	/** 댓글 등록 / 수정(multipart). 파라미터: contents, commentId(수정), parentCommentId(대댓글), file, removeFileIds */
	@PostMapping("/{articleId}/comments")
	public ResponseResult<?> commentSave(@PathVariable("articleId") long articleId
			, @Valid BoardCommentRequestDTO boardCommentRequestDTO, BindingResult result, HttpServletRequest req) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		String boardCode = VarsqlUtils.getVonnid(req);
		boardService.checkBoardArticle(boardCode, articleId);

		boardCommentRequestDTO.setBoardCode(boardCode);
		boardCommentRequestDTO.setArticleId(articleId);
		return boardService.commentSave(articleId, boardCommentRequestDTO);
	}

	/** 댓글 삭제(작성자만) */
	@DeleteMapping("/{articleId}/comments/{commentId}")
	public ResponseResult<?> commentDelete(@PathVariable("articleId") long articleId, @PathVariable("commentId") long commentId, HttpServletRequest req) throws Exception {
		boardService.checkBoardArticle(VarsqlUtils.getVonnid(req), articleId);
		return boardService.commentDelete(articleId, commentId);
	}

	/** 첨부 다운로드. 파라미터: downFileName(여러 파일 zip 이름) */
	@GetMapping("/{articleId}/files/{fileId}")
	public void fileDownload(@PathVariable("articleId") long articleId, @PathVariable("fileId") long fileId
			, @RequestParam(value = "downFileName", required = false) String downFileName
			, HttpServletRequest req, HttpServletResponse res) throws Exception {
		boardService.checkBoardArticle(VarsqlUtils.getVonnid(req), articleId);
		writeBoardFiles(boardService.findFileList(articleId, fileId), downFileName, req, res);
	}

	/** 게시판 첨부 내려받기(파일이 여러 개면 zip). 없으면 JSON 응답 */
	public static void writeBoardFiles(List<BoardFileEntity> fileList, String downFileName, HttpServletRequest req, HttpServletResponse res) throws Exception {
		if(fileList.size() < 1) {
			VarsqlUtils.writeJson(res, VarsqlUtils.notFoundResult("msg.file.notfound"));
			return;
		}

		String fileName;
		if(fileList.size() == 1) {
			fileName = fileList.get(0).getFileName();
		}else {
			fileName = (downFileName == null || downFileName.isBlank()) ? "downloadFile" : java.net.URLDecoder.decode(downFileName, "UTF-8");
			fileName = fileName + ".zip";
		}

		FileServiceUtils.fileDownload(req, res, fileName, fileList.toArray(new FileBaseEntity[0]));
	}
}
