package com.varsql.web.configuration.websocket;
import java.util.Arrays;

import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

import com.varsql.web.constants.WebSocketConstants;

/**
 * -----------------------------------------------------------------------------
* @fileName		: WebSocketBrokerConfig.java
* @desc		: web socket broker
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 10. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketBrokerConfig implements WebSocketMessageBrokerConfigurer {
	
    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
    	
        config.enableSimpleBroker(Arrays.asList(WebSocketConstants.Type.values()).stream().map(item -> item.getPrefix()).toArray(String[]::new));
        config.setApplicationDestinationPrefixes(WebSocketConstants.APP_DESTINATION_PREFIX);
        config.setUserDestinationPrefix(WebSocketConstants.Type.USER.getPrefix());
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
    	
    	for(WebSocketConstants.Type type : WebSocketConstants.Type.values()) {
    		if(type.getEndPoint() != null) {
    			registry.addEndpoint(type.getEndPoint()).withSockJS();
    		}
    	}
    }

}