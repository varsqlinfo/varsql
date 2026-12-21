package com.varsql.web.app.ai.provider;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import org.springframework.stereotype.Component;

/**
 * JDK HttpClient 로 호출한다.
 */
@Component
public class JdkAiHttpTransport implements AiHttpTransport {

	private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	@Override
	public Response post(String url, Map<String, String> headers, String jsonBody, int timeoutMs) {
		HttpRequest.Builder builder;
		try {
			builder = HttpRequest.newBuilder(URI.create(url));
		} catch (IllegalArgumentException e) {
			throw new AiProviderException(AiProviderException.Type.BAD_REQUEST, "ai provider url is invalid");
		}
		builder.timeout(Duration.ofMillis(timeoutMs)).header("Content-Type", "application/json");
		headers.forEach(builder::header);
		builder.POST(HttpRequest.BodyPublishers.ofString(jsonBody, StandardCharsets.UTF_8));

		try {
			HttpResponse<String> response = client.send(builder.build(), HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
			return new Response(response.statusCode(), response.body());
		} catch (HttpTimeoutException e) {
			throw new AiProviderException(AiProviderException.Type.TIMEOUT, "ai provider request timeout", e);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
			throw new AiProviderException(AiProviderException.Type.CONNECT, "ai provider request interrupted", e);
		} catch (Exception e) {
			throw new AiProviderException(AiProviderException.Type.CONNECT, "ai provider connect fail", e);
		}
	}
}
