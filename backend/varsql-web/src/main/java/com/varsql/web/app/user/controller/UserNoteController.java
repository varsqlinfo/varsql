package com.varsql.web.app.user.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.user.service.UserNoteServiceImpl;
import com.varsql.web.constants.MessageType;
import com.varsql.web.dto.user.NoteRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 쪽지 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/user/notes).
 */
@RestController
@RequestMapping("/api/user/notes")
@RequiredArgsConstructor
public class UserNoteController {

	private final UserNoteServiceImpl userNoteServiceImpl;

	/** 쪽지 보내기. 파라미터: noteTitle, noteCont, recvId(받는 사람 viewid, ';;' 구분) */
	@PostMapping
	public ResponseResult<?> sendNote(@Valid NoteRequestDTO noteInfo, BindingResult result) throws Exception {
		return send(noteInfo, result, false);
	}

	/** 쪽지 다시 보내기(답장 포함). 파라미터: noteId, parentNoteId, reNoteCont ... */
	@PostMapping("/resend")
	public ResponseResult<?> resendNote(@Valid NoteRequestDTO noteInfo, BindingResult result) throws Exception {
		return send(noteInfo, result, true);
	}

	private ResponseResult<?> send(NoteRequestDTO noteInfo, BindingResult result, boolean resend) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		noteInfo.setNoteType(MessageType.NOTE);
		return userNoteServiceImpl.insertSendNoteInfo(noteInfo, resend);
	}

	/** 쪽지 목록. 파라미터: viewMode(send, recv), page, pageSize, searchValue */
	@GetMapping
	public ResponseResult<?> list(@RequestParam(value = "viewMode", required = true) String viewMode, HttpServletRequest req) throws Exception {
		return userNoteServiceImpl.selectUserMsg(viewMode, HttpUtils.getSearchParameter(req));
	}

	/** 알림 메시지(헤더의 새 쪽지 / 알림). 파라미터: viewMode */
	@GetMapping("/messages")
	public ResponseResult<?> message(@RequestParam(value = "viewMode", required = true) String viewMode, HttpServletRequest req) throws Exception {
		return userNoteServiceImpl.selectMessageInfo(viewMode, HttpUtils.getSearchParameter(req));
	}

	/** 쪽지 읽음 표시(받은 사람 본인만) */
	@PutMapping("/{noteId}/view")
	public ResponseResult<?> updMsgViewDt(@PathVariable("noteId") String noteId) throws Exception {
		return userNoteServiceImpl.updateNoteViewDate(noteId);
	}

	/** 답장 목록 */
	@GetMapping("/{noteId}/replies")
	public ResponseResult<?> msgReplyList(NoteRequestDTO noteInfo) throws Exception {
		return userNoteServiceImpl.selectUserMsgReply(noteInfo);
	}

	/** 쪽지 삭제. 파라미터: viewMode(send, recv), selectItem(쉼표로 구분한 noteId) */
	@DeleteMapping
	public ResponseResult<?> deleteMsg(@RequestParam(value = "viewMode", required = true) String viewMode
			,@RequestParam(value = "selectItem", required = true) String selectItem) throws Exception {
		return userNoteServiceImpl.deleteUserMsg(viewMode, selectItem);
	}
}
