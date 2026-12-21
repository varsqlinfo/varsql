package com.varsql.web.common.i18n;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

/** 서버 메시지 자리 바꾸기(번호 자리, 기존 화면의 이름 자리, 줄바꿈) */
class ServerMessagesTest {

	@Test
	void formatsNumberedAndNamedPlaceholders() {
		assertEquals("최대 10자", ServerMessages.format("최대 {0}자", 10));
		assertEquals("b a", ServerMessages.format("{1} {0}", "a", "b"));
		// 이름 자리는 앞에서부터 인자를 쓴다
		assertEquals("에러코드 : 500\n관리자에게 문의", ServerMessages.format("에러코드 : {errorCode}\\n관리자에게 문의", 500));
		// 인자가 없으면 그대로 둔다
		assertEquals("{accept} {0}", ServerMessages.format("{accept} {0}"));
		// 정규식 특수 문자($, \)가 있어도 그대로 넣는다
		assertEquals("값 $1\\x", ServerMessages.format("값 {0}", "$1\\x"));
		assertEquals("시스템 에러\n잠시후", ServerMessages.format("시스템 에러<br/>잠시후"));
		assertNull(ServerMessages.format(null));
	}
}
