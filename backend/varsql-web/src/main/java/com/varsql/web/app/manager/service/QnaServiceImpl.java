package com.varsql.web.app.manager.service;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

import com.varsql.web.common.service.AbstractService;
import com.varsql.web.dto.user.QnARequesetDTO;
import com.varsql.web.model.entity.app.QnAEntity;
import com.varsql.web.repository.app.QnAEntityRepository;
import com.varsql.web.repository.spec.QnASpec;
import com.varsql.web.util.DefaultValueUtils;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;

import lombok.RequiredArgsConstructor;

/**
 *
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: QnaServiceImpl.java
* @DESC		: qna service
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2019. 1. 10. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
@RequiredArgsConstructor
public class QnaServiceImpl extends AbstractService{

	private final QnAEntityRepository qnaEntityRepository;

	/**
	 *
	 * @Method Name  : selectQnaMgmtList
	 * @Method 설명 : qna 매니저 목록.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 1. 10.
	 * @변경이력  :
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectQnaMgmtList(SearchParameter searchParameter) {

		Page<QnAEntity> result = qnaEntityRepository.findAll(
			QnASpec.answerTypeSearch(searchParameter)
			, VarsqlUtils.convertSearchInfoToPage(searchParameter)
		);

		return VarsqlUtils.getResponseResult(result, searchParameter);

	}

	/**
	 *
	 * @Method Name  : updateQnaAnswerContent
	 * @Method 설명 : qna answer 업데이트.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 1. 10.
	 * @변경이력  :
	 * @param qnaInfo
	 * @return
	 */
	public ResponseResult updateQnaAnswerContent(QnARequesetDTO qnaInfo) {
		if(qnaInfo.getAnswer() == null || qnaInfo.getAnswer().isBlank()) {
			return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "answer is required", com.daracl.common.app.beans.api.ItemResponse.of("answer"));
		}

		QnAEntity qnaEntity = qnaEntityRepository.findByQnaid(qnaInfo.getQnaid());

		if(qnaEntity == null) {
			return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.NOT_FOUND, null, "qna not found : " + qnaInfo.getQnaid());
		}

		qnaEntity.setAnswer(qnaInfo.getAnswer());
		qnaEntity.setAnswerId(SecurityUtil.userViewId());
		qnaEntity.setAnswerDt(DefaultValueUtils.currentTimestamp());

		qnaEntityRepository.save(qnaEntity);

		return VarsqlUtils.getResponseResultItemOne(1);

	}
}