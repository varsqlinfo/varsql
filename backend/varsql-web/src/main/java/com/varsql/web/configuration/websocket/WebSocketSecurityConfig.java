package com.varsql.web.configuration.websocket;

import java.util.Arrays;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.Message;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.config.annotation.web.socket.EnableWebSocketSecurity;
import org.springframework.security.messaging.access.intercept.MessageMatcherDelegatingAuthorizationManager;

import com.varsql.web.constants.WebSocketConstants;

/**
 * -----------------------------------------------------------------------------
* @fileName		: WebSocketSecurityConfig.java
* @desc		: web socket 메시지 인가 설정
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 10. 21. 			ytkim			최초작성
*2026. 12. 19.			varsql			Spring Security 6 (@EnableWebSocketSecurity) 로 전환

*-----------------------------------------------------------------------------
 */
@Configuration
@EnableWebSocketSecurity
public class WebSocketSecurityConfig {

	@Bean
	public AuthorizationManager<Message<?>> messageAuthorizationManager(MessageMatcherDelegatingAuthorizationManager.Builder messages) {
		String[] destMatchers = Arrays.stream(WebSocketConstants.Type.values())
			.map(WebSocketConstants.Type::getDestMatcher)
			.toArray(String[]::new);

		messages
			.simpDestMatchers(destMatchers).authenticated()
			.anyMessage().authenticated();

		return messages.build();
	}

	/**
	 * 기존 설정(sameOriginDisabled = true)과 같이 STOMP CONNECT 프레임의 CSRF 검사를 하지 않는다.
	 * '@EnableWebSocketSecurity' 는 이 이름의 빈이 있으면 기본 CSRF 인터셉터 대신 사용한다.
	 * (HTTP 핸드셰이크는 세션 인증과 /ws/** CSRF 제외 규칙을 그대로 따른다)
	 */
	@Bean
	public ChannelInterceptor csrfChannelInterceptor() {
		return new ChannelInterceptor() {};
	}
}
