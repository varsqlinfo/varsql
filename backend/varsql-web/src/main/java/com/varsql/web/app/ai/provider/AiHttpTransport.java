package com.varsql.web.app.ai.provider;

import java.util.Map;

/**
 * AI Provider 로 보내는 HTTP 호출. 테스트에서 바꿔 끼울 수 있게 나눴다.
 */
public interface AiHttpTransport {

	class Response {
		public final int status;
		public final String body;

		public Response(int status, String body) {
			this.status = status;
			this.body = body == null ? "" : body;
		}
	}

	/**
	 * JSON 본문을 POST 한다.
	 *
	 * @throws AiProviderException 연결 실패(CONNECT) / 시간 초과(TIMEOUT)
	 */
	Response post(String url, Map<String, String> headers, String jsonBody, int timeoutMs);
}
