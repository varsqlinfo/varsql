package com.varsql.web.repository.spec;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;

import com.varsql.web.model.EntityValueConstants;

/**
 * 검색 구분(search_category)이 없거나 모르는 값일 때 500 이 나지 않는지.
 */
class SearchCategoryTest {

	@Test
	void QnA_답변_구분은_없거나_모르면_전체() {
		assertEquals(EntityValueConstants.SCH_CATG_ALLYN.ALL, QnASpec.answerCategory(null));
		assertEquals(EntityValueConstants.SCH_CATG_ALLYN.ALL, QnASpec.answerCategory("x"));
		assertEquals(EntityValueConstants.SCH_CATG_ALLYN.Y, QnASpec.answerCategory("Y"));
		assertEquals(EntityValueConstants.SCH_CATG_ALLYN.N, QnASpec.answerCategory("n"));
	}

	@Test
	void 오류_로그_구분은_없거나_모르면_제목() {
		assertEquals(ExceptionLogSpec.SCH_CATG.TITLE, ExceptionLogSpec.SCH_CATG.findCode(null));
		assertEquals(ExceptionLogSpec.SCH_CATG.TITLE, ExceptionLogSpec.SCH_CATG.findCode(""));
		assertEquals(ExceptionLogSpec.SCH_CATG.SERVER, ExceptionLogSpec.SCH_CATG.findCode("server"));
	}
}
