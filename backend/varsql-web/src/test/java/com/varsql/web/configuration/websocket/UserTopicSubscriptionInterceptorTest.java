package com.varsql.web.configuration.websocket;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.security.Principal;

import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

class UserTopicSubscriptionInterceptorTest {

	private final UserTopicSubscriptionInterceptor interceptor = new UserTopicSubscriptionInterceptor();

	private static Message<byte[]> frame(StompCommand command, String destination, Principal user) {
		StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
		accessor.setDestination(destination);
		accessor.setUser(user);
		accessor.setLeaveMutable(true);
		return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
	}

	private static Principal login(String viewid) {
		return new UsernamePasswordAuthenticationToken(viewid, null);
	}

	@Test
	void ownTopicIsAllowed() {
		Message<byte[]> message = frame(StompCommand.SUBSCRIBE, "/user/topic/V1", login("V1"));
		assertSame(message, interceptor.preSend(message, null));
	}

	@Test
	void otherUserTopicIsDenied() {
		assertThrows(MessageDeliveryException.class, () -> interceptor.preSend(frame(StompCommand.SUBSCRIBE, "/user/topic/V2", login("V1")), null));
		assertThrows(MessageDeliveryException.class, () -> interceptor.preSend(frame(StompCommand.SUBSCRIBE, "/user/topic/V1", null), null));
	}

	@Test
	void otherFramesAndDestinationsPass() {
		Message<byte[]> send = frame(StompCommand.SEND, "/user/topic/V2", login("V1"));
		assertSame(send, interceptor.preSend(send, null));
		Message<byte[]> database = frame(StompCommand.SUBSCRIBE, "/user/database/X", login("V1"));
		assertSame(database, interceptor.preSend(database, null));
	}
}
