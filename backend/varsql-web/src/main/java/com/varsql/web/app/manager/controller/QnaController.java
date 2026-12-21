package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.QnaServiceImpl;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.dto.user.QnARequesetDTO;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 문의 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/qna).
 */
@RestController
@RequestMapping("/api/manager/qna")
@RequiredArgsConstructor
public class QnaController {

	private final QnaServiceImpl qnaServiceImpl;

	/** 문의 목록. 권한 / 사용자 조건은 기존과 같이 서버에서 넣는다 */
	@GetMapping
	public ResponseResult<?> qnaMgmtList(HttpServletRequest req) throws Exception {
		SearchParameter searchParameter = HttpUtils.getSearchParameter(req);
		searchParameter.addCustomParam(HttpParamConstants.ROLE, SecurityUtil.loginRole(req));
		searchParameter.addCustomParam(HttpParamConstants.UID, SecurityUtil.userViewId(req));
		return qnaServiceImpl.selectQnaMgmtList(searchParameter);
	}

	/** 답변 등록 / 수정. 파라미터: answer (qnaid 는 경로 값) */
	@PutMapping("/{qnaid}/answer")
	public ResponseResult<?> qnaUpdate(@Valid QnARequesetDTO qnaInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return qnaServiceImpl.updateQnaAnswerContent(qnaInfo);
	}
}
