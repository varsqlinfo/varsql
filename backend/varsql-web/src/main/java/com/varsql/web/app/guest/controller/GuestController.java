package com.varsql.web.app.guest.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.user.service.UserPreferencesServiceImpl;
import com.varsql.web.dto.user.QnARequesetDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * guest(승인 대기 사용자) 문의 REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/guest/qna). guest 메인 화면은 React 로 대체한다.
 */
@RestController
@RequestMapping("/api/guest/qna")
@RequiredArgsConstructor
public class GuestController {

	private final UserPreferencesServiceImpl userPreferencesServiceImpl;

	@GetMapping
	public ResponseResult<?> qnalist(HttpServletRequest req) throws Exception {
		return userPreferencesServiceImpl.searchQna(HttpUtils.getSearchParameter(req));
	}

	/** 문의 등록. 검증 실패 시 기존과 같이 body.list 에 오류 목록 */
	@PostMapping
	public ResponseResult<?> qna(@Valid QnARequesetDTO qnaInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		qnaInfo.setQnaid(null);
		return userPreferencesServiceImpl.saveQnaInfo(qnaInfo, true);
	}

	/** 문의 수정(본인 글만) */
	@PutMapping("/{qnaid}")
	public ResponseResult<?> qnaUpdate(@PathVariable("qnaid") String qnaid, @Valid QnARequesetDTO qnaInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		qnaInfo.setQnaid(qnaid);
		return userPreferencesServiceImpl.saveQnaInfo(qnaInfo, false);
	}

	/** 문의 삭제(본인 글, 답변 전만) */
	@DeleteMapping("/{qnaid}")
	public ResponseResult<?> qnaDelete(@PathVariable("qnaid") String qnaid) throws Exception {
		return userPreferencesServiceImpl.deleteQnaInfo(qnaid);
	}
}
