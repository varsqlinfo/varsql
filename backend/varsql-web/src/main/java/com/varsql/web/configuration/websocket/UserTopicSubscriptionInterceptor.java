package com.varsql.web.configuration.websocket;

import java.security.Principal;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.core.Authentication;

import com.varsql.web.constants.WebSocketConstants;
import com.varsql.web.util.SecurityUtil;

/**
 * 사용자 알림 구독 검사: '/user/topic/{viewid}' 는 로그인 사용자 본인의 viewid 만 구독할 수 있다.
 * (이전에는 로그인한 사용자면 다른 사용자의 쪽지 / 차단 알림도 구독할 수 있었다)
 *
 * <pre>
 * DATE			AUTHOR			DESCRIPTION
 * 2026. 12. 20.	varsql REST 전환 작업	최초 작성
 * </pre>
 */
public class UserTopicSubscriptionInterceptor implements ChannelInterceptor {

	private static final String USER_TOPIC_PREFIX = WebSocketConstants.Type.USER_TOPIC.getClientDestination() + "/";

	@Override
	public Message<?> preSend(Message<?> message, MessageChannel channel) {
		StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);

		if(accessor == null || !StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
			return message;
		}

		String destination = accessor.getDestination();
		if(destination == null || !destination.startsWith(USER_TOPIC_PREFIX)) {
			return message;
		}

		String viewid = destination.substring(USER_TOPIC_PREFIX.length());
		Principal user = accessor.getUser();
		String loginViewid = user instanceof Authentication auth ? SecurityUtil.userViewId(auth) : null;

		if(loginViewid == null || !loginViewid.equals(viewid)) {
			throw new MessageDeliveryException(message, "subscribe denied : " + destination);
		}
		return message;
	}
}
