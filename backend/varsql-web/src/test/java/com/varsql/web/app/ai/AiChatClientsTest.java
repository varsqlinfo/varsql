package com.varsql.web.app.ai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.web.app.ai.provider.AiChatClients;
import com.varsql.web.app.ai.provider.AiHttpTransport;
import com.varsql.web.app.ai.provider.AiProviderException;

/**
 * Provider 별 호출 형식(주소, 인증 헤더, 본문)과 응답 읽기. 실제로 호출하지 않는다.
 */
class AiChatClientsTest {

	private final ObjectMapper mapper = new ObjectMapper();

	private String url;
	private Map<String, String> headers;
	private JsonNode body;

	private AiHttpTransport transport(int status, String response) {
		return (requestUrl, requestHeaders, jsonBody, timeoutMs) -> {
			url = requestUrl;
			headers = requestHeaders;
			try {
				body = mapper.readTree(jsonBody);
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
			return new AiHttpTransport.Response(status, response);
		};
	}

	private AiChatClients.Request request(String providerCode, String baseUrl) throws Exception {
		AiChatClients.Request request = new AiChatClients.Request();
		request.providerCode = providerCode;
		request.baseUrl = baseUrl;
		request.apiKey = "secret-key";
		request.modelCode = "model-x";
		request.system = "system text";
		request.messages = List.of(AiChatClients.Message.user("q1"), AiChatClients.Message.assistant("a1"), AiChatClients.Message.user("q2"));
		request.maxTokens = 1000;
		request.timeoutMs = 5000;
		request.jsonOutput = true;
		request.options = mapper.readTree("{\"temperature\":0.1}");
		return request;
	}

	@Test
	void anthropic_형식() throws Exception {
		AiChatClients.Request request = request("anthropic", "https://api.anthropic.com/");
		request.apiVersion = "2023-06-01";
		AiChatClients.Result result = AiChatClients.chat(
				transport(200, "{\"content\":[{\"type\":\"text\",\"text\":\"hello\"}],\"usage\":{\"input_tokens\":3,\"output_tokens\":4}}"), request);

		assertEquals("https://api.anthropic.com/v1/messages", url);
		assertEquals("secret-key", headers.get("x-api-key"));
		assertEquals("2023-06-01", headers.get("anthropic-version"));
		assertEquals("model-x", body.path("model").asText());
		assertEquals(1000, body.path("max_tokens").asInt());
		assertEquals("system text", body.path("system").asText());
		assertEquals(3, body.path("messages").size());
		assertEquals("assistant", body.path("messages").path(1).path("role").asText());
		assertEquals(0.1, body.path("temperature").asDouble());
		assertEquals("hello", result.text);
		assertEquals(7, result.tokens);
	}

	@Test
	void openai_호환_형식() throws Exception {
		AiChatClients.Result result = AiChatClients.chat(
				transport(200, "{\"choices\":[{\"message\":{\"content\":\"hi\"}}],\"usage\":{\"total_tokens\":9}}"), request("mistral", "https://api.mistral.ai/v1"));

		assertEquals("https://api.mistral.ai/v1/chat/completions", url);
		assertEquals("Bearer secret-key", headers.get("Authorization"));
		assertEquals("system", body.path("messages").path(0).path("role").asText());
		assertEquals(4, body.path("messages").size());
		assertEquals(1000, body.path("max_tokens").asInt());
		assertEquals("json_object", body.path("response_format").path("type").asText());
		assertEquals("hi", result.text);
		assertEquals(9, result.tokens);

		// OpenAI 는 max_completion_tokens 를 쓴다
		AiChatClients.chat(transport(200, "{\"choices\":[{\"message\":{\"content\":\"hi\"}}]}"), request("openai", "https://api.openai.com/v1"));
		assertEquals(1000, body.path("max_completion_tokens").asInt());
		assertFalse(body.has("max_tokens"));
	}

	@Test
	void gemini_형식() throws Exception {
		AiChatClients.Request request = request("gemini", "https://generativelanguage.googleapis.com");
		request.apiVersion = "v1beta";
		AiChatClients.Result result = AiChatClients.chat(
				transport(200, "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"a\"},{\"text\":\"b\"}]}}],\"usageMetadata\":{\"totalTokenCount\":5}}"), request);

		assertEquals("https://generativelanguage.googleapis.com/v1beta/models/model-x:generateContent", url);
		assertEquals("secret-key", headers.get("x-goog-api-key"));
		assertEquals("system text", body.path("systemInstruction").path("parts").path(0).path("text").asText());
		assertEquals("model", body.path("contents").path(1).path("role").asText());
		assertEquals(1000, body.path("generationConfig").path("maxOutputTokens").asInt());
		assertEquals("application/json", body.path("generationConfig").path("responseMimeType").asText());
		assertEquals(0.1, body.path("generationConfig").path("temperature").asDouble());
		assertEquals("ab", result.text);
		assertEquals(5, result.tokens);
	}

	@Test
	void 오류_종류와_오류_본문() throws Exception {
		assertEquals(AiProviderException.Type.AUTH, fail(401));
		assertEquals(AiProviderException.Type.RATE_LIMIT, fail(429));
		assertEquals(AiProviderException.Type.SERVER, fail(503));
		assertEquals(AiProviderException.Type.BAD_REQUEST, fail(400));
		assertTrue(AiProviderException.Type.RATE_LIMIT.retryable());
		assertFalse(AiProviderException.Type.AUTH.retryable());

		// 빈 답
		AiProviderException empty = assertThrows(AiProviderException.class,
				() -> AiChatClients.chat(transport(200, "{\"choices\":[]}"), request("openai", "https://api.openai.com/v1")));
		assertEquals(AiProviderException.Type.EMPTY, empty.getType());
	}

	private AiProviderException.Type fail(int status) throws Exception {
		AiChatClients.Request request = request("openai", "https://api.openai.com/v1");
		AiProviderException e = assertThrows(AiProviderException.class, () -> AiChatClients.chat(transport(status, "{\"error\":\"provider detail\"}"), request));
		// 오류 본문과 API Key 는 메시지에 넣지 않는다(본문은 detail 로만)
		assertFalse(e.getMessage().contains("provider detail"));
		assertFalse(e.getMessage().contains("secret-key"));
		assertEquals("{\"error\":\"provider detail\"}", e.getDetail());
		return e.getType();
	}
}
