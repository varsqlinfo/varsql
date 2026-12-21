package com.varsql.web.app.ai.provider;

import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * Provider 별 호출 형식. PROVIDER_CODE 로 고른다.
 *
 * <ul>
 *   <li>anthropic : Messages API (POST /v1/messages)</li>
 *   <li>gemini : generateContent (POST /{version}/models/{model}:generateContent)</li>
 *   <li>그 밖 : OpenAI 호환 Chat Completions (POST /chat/completions)</li>
 * </ul>
 * API Key 와 Provider 가 준 오류 본문은 예외 메시지 / 응답에 넣지 않는다.
 */
public final class AiChatClients {

	private static final ObjectMapper MAPPER = new ObjectMapper();

	private AiChatClients() {
	}

	/** 한 번의 대화 요청 */
	public static class Request {
		public String providerCode;
		public String baseUrl;
		public String apiKey;
		public String apiVersion;
		public String modelCode;
		public String system;
		/** 순서대로 user / assistant */
		public List<Message> messages;
		public int maxTokens;
		public int timeoutMs;
		/** JSON 객체만 답하게 한다(지원하는 모델만) */
		public boolean jsonOutput;
		/** 모델 옵션(JSON 객체). 요청 본문에 더한다 */
		public JsonNode options;
	}

	public static class Message {
		public final String role;
		public final String text;

		public Message(String role, String text) {
			this.role = role;
			this.text = text;
		}

		public static Message user(String text) {
			return new Message("user", text);
		}

		public static Message assistant(String text) {
			return new Message("assistant", text);
		}
	}

	public static class Result {
		public final String text;
		public final int tokens;

		public Result(String text, int tokens) {
			this.text = text;
			this.tokens = tokens;
		}
	}

	public static Result chat(AiHttpTransport transport, Request request) {
		String code = request.providerCode == null ? "" : request.providerCode.toLowerCase(Locale.ROOT);
		if ("anthropic".equals(code)) {
			return anthropic(transport, request);
		}
		if ("gemini".equals(code)) {
			return gemini(transport, request);
		}
		return openAiCompatible(transport, request, "openai".equals(code));
	}

	private static Result anthropic(AiHttpTransport transport, Request request) {
		ObjectNode body = MAPPER.createObjectNode();
		body.put("model", request.modelCode);
		body.put("max_tokens", request.maxTokens);
		if (hasText(request.system)) {
			body.put("system", request.system);
		}
		ArrayNode messages = body.putArray("messages");
		for (Message message : request.messages) {
			messages.addObject().put("role", message.role).put("content", message.text);
		}
		mergeOptions(body, request.options);

		Map<String, String> headers = new LinkedHashMap<>();
		headers.put("x-api-key", request.apiKey);
		headers.put("anthropic-version", hasText(request.apiVersion) ? request.apiVersion : "2023-06-01");

		JsonNode response = call(transport, join(request.baseUrl, "/v1/messages"), headers, body, request.timeoutMs);

		StringBuilder text = new StringBuilder();
		for (JsonNode block : response.path("content")) {
			if ("text".equals(block.path("type").asText())) {
				text.append(block.path("text").asText(""));
			}
		}
		JsonNode usage = response.path("usage");
		return result(text.toString(), usage.path("input_tokens").asInt(0) + usage.path("output_tokens").asInt(0));
	}

	private static Result openAiCompatible(AiHttpTransport transport, Request request, boolean openAi) {
		ObjectNode body = MAPPER.createObjectNode();
		body.put("model", request.modelCode);
		// OpenAI 의 새 모델은 max_tokens 대신 max_completion_tokens 를 받는다
		body.put(openAi ? "max_completion_tokens" : "max_tokens", request.maxTokens);
		ArrayNode messages = body.putArray("messages");
		if (hasText(request.system)) {
			messages.addObject().put("role", "system").put("content", request.system);
		}
		for (Message message : request.messages) {
			messages.addObject().put("role", message.role).put("content", message.text);
		}
		if (request.jsonOutput) {
			body.putObject("response_format").put("type", "json_object");
		}
		mergeOptions(body, request.options);

		Map<String, String> headers = new LinkedHashMap<>();
		headers.put("Authorization", "Bearer " + request.apiKey);

		JsonNode response = call(transport, join(request.baseUrl, "/chat/completions"), headers, body, request.timeoutMs);

		String text = response.path("choices").path(0).path("message").path("content").asText("");
		return result(text, response.path("usage").path("total_tokens").asInt(0));
	}

	private static Result gemini(AiHttpTransport transport, Request request) {
		ObjectNode body = MAPPER.createObjectNode();
		if (hasText(request.system)) {
			body.putObject("systemInstruction").putArray("parts").addObject().put("text", request.system);
		}
		ArrayNode contents = body.putArray("contents");
		for (Message message : request.messages) {
			ObjectNode content = contents.addObject();
			content.put("role", "assistant".equals(message.role) ? "model" : "user");
			content.putArray("parts").addObject().put("text", message.text);
		}
		ObjectNode config = body.putObject("generationConfig");
		config.put("maxOutputTokens", request.maxTokens);
		if (request.jsonOutput) {
			config.put("responseMimeType", "application/json");
		}
		mergeOptions(config, request.options);

		Map<String, String> headers = new LinkedHashMap<>();
		headers.put("x-goog-api-key", request.apiKey);

		String version = hasText(request.apiVersion) ? request.apiVersion : "v1beta";
		String url = join(request.baseUrl, "/" + version + "/models/" + encodePath(request.modelCode) + ":generateContent");
		JsonNode response = call(transport, url, headers, body, request.timeoutMs);

		StringBuilder text = new StringBuilder();
		for (JsonNode part : response.path("candidates").path(0).path("content").path("parts")) {
			text.append(part.path("text").asText(""));
		}
		return result(text.toString(), response.path("usageMetadata").path("totalTokenCount").asInt(0));
	}

	private static Result result(String text, int tokens) {
		if (!hasText(text)) {
			throw new AiProviderException(AiProviderException.Type.EMPTY, "ai response is empty");
		}
		return new Result(text, tokens);
	}

	private static JsonNode call(AiHttpTransport transport, String url, Map<String, String> headers, ObjectNode body, int timeoutMs) {
		AiHttpTransport.Response response = transport.post(url, headers, body.toString(), timeoutMs);
		int status = response.status;
		if (status < 200 || status >= 300) {
			AiProviderException.Type type;
			if (status == 401 || status == 403) type = AiProviderException.Type.AUTH;
			else if (status == 429) type = AiProviderException.Type.RATE_LIMIT;
			else if (status >= 500) type = AiProviderException.Type.SERVER;
			else type = AiProviderException.Type.BAD_REQUEST;
			// 오류 본문은 서버 로그에만 남기도록 따로 넘긴다
			throw new AiProviderException(type, "ai provider http status : " + status, response.body);
		}
		try {
			return MAPPER.readTree(response.body);
		} catch (Exception e) {
			throw new AiProviderException(AiProviderException.Type.SERVER, "ai provider response is not json", response.body);
		}
	}

	/** 모델 옵션(JSON 객체)을 요청 본문에 더한다. 이미 있는 키는 덮어쓴다 */
	private static void mergeOptions(ObjectNode target, JsonNode options) {
		if (options == null || !options.isObject()) {
			return;
		}
		for (Iterator<Map.Entry<String, JsonNode>> it = options.fields(); it.hasNext();) {
			Map.Entry<String, JsonNode> entry = it.next();
			target.set(entry.getKey(), entry.getValue());
		}
	}

	private static String join(String baseUrl, String path) {
		String base = baseUrl == null ? "" : baseUrl.trim();
		while (base.endsWith("/")) {
			base = base.substring(0, base.length() - 1);
		}
		// 주소에 이미 경로가 들어 있으면 겹치지 않게 한다(…/v1 + /v1/messages)
		if (path.startsWith("/v1/") && base.endsWith("/v1")) {
			return base + path.substring(3);
		}
		return base + path;
	}

	private static String encodePath(String value) {
		return java.net.URLEncoder.encode(value, java.nio.charset.StandardCharsets.UTF_8).replace("+", "%20");
	}

	private static boolean hasText(String value) {
		return value != null && !value.trim().isEmpty();
	}
}
