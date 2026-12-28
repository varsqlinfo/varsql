package com.varsql.web.security;

import com.varsql.web.constants.SecurityConstants;
import com.daracl.common.app.beans.ResponseResult;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.app.beans.api.ResponseHeader;
import java.io.IOException;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.authentication.AuthenticationFailureHandler;
import org.springframework.stereotype.Component;

import com.varsql.core.common.constants.LocaleConstants;
import com.varsql.web.constants.HttpHeaderConstants;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.exception.BlockingUserException;
import com.daracl.common.utils.StringUtils;

@Component
public class VarsqlAuthenticationFailHandler implements AuthenticationFailureHandler {

	/** 로그인 실패 메시지 코드(기존 로그인 화면과 같은 코드) */
	public static final String LOGIN_FAIL_MESSAGE_CODE = "msg.login.fail";
	/** 차단 사용자 메시지 코드 */
	public static final String BLOCKING_USER_MESSAGE_CODE = "error.blocking.user";
    @Override
    public void onAuthenticationFailure(HttpServletRequest req, HttpServletResponse res, AuthenticationException ex)
            throws IOException, ServletException {

    	// React(SPA) 로그인: JSON 응답. 실패 사유(아이디 없음 / 비밀번호 불일치)는 구분하지 않고 같은 메시지 코드로 내려준다.
    	// 예외 메시지에 입력한 아이디가 들어 있어 계정 존재 여부가 드러나므로 차단 사용자 외에는 메시지를 넣지 않는다(varhub 와 동일).
    	// 비밀번호는 맞았고 추가 인증(OTP)이 남았다 : 다음에 할 일을 내려준다(로그인 실패가 아니다)
    	if (ex instanceof LoginOtpService.Required otp) {
    		res.setHeader("Cache-Control", "no-store");
    		VarsqlUtils.writeJson(res, ResponseResult.item(otp.getNext()));
    		return;
    	}

    	if(VarsqlUtils.isAjaxRequest(req)) {
    		boolean blockingUser = ex instanceof BlockingUserException;
    		ResponseHeader.ResponseHeaderBuilder header = ResponseHeader.builder()
    				.status(HttpServletResponse.SC_UNAUTHORIZED)
    				.resultCode(blockingUser ? ResultStatusCode.FORBIDDEN : ResultStatusCode.LOGIN_INVALID);
    		// 문구는 요청 언어(로그인 화면에서 고른 언어 → Accept-Language)
    		String messageCode = blockingUser ? BLOCKING_USER_MESSAGE_CODE : LOGIN_FAIL_MESSAGE_CODE;
    		header.messageCode(messageCode).resultMessage(ServerMessages.get(req, messageCode));
    		VarsqlUtils.writeJson(res, ResponseResult.of(header.build(), null), HttpServletResponse.SC_UNAUTHORIZED);
    		return;
    	}
    	
    	// 화면(React)은 항상 ajax 로 로그인한다. 그 밖의 요청은 로그인 화면으로 돌려보낸다
    	res.sendRedirect(req.getContextPath() + SecurityConstants.APP_LOGIN_URL);
    }
 
}