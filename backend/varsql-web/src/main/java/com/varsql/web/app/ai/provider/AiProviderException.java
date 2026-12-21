package com.varsql.web.app.ai.provider;

/**
 * AI Provider 호출 실패. detail(Provider 가 준 오류 본문)은 서버 로그에만 남긴다.
 */
public class AiProviderException extends RuntimeException {

	private static final long serialVersionUID = 1L;

	public enum Type {
		/** 인증 실패(API Key) */
		AUTH,
		/** 한도 초과 */
		RATE_LIMIT,
		/** Provider 서버 오류 */
		SERVER,
		/** 요청 오류(모델 이름, 옵션 등) */
		BAD_REQUEST,
		/** 응답 시간 초과 */
		TIMEOUT,
		/** 연결 실패 */
		CONNECT,
		/** 빈 응답 */
		EMPTY,
		/** 쓸 수 있는 모델 / Provider 설정이 없다 */
		NOT_CONFIGURED;

		/** 다시 시도해 볼 만한 오류인지 */
		public boolean retryable() {
			return this == RATE_LIMIT || this == SERVER || this == CONNECT;
		}
	}

	private final Type type;

	private final String detail;

	public AiProviderException(Type type, String message) {
		this(type, message, (String) null);
	}

	public AiProviderException(Type type, String message, String detail) {
		super(message);
		this.type = type;
		this.detail = detail;
	}

	public AiProviderException(Type type, String message, Throwable cause) {
		super(message, cause);
		this.type = type;
		this.detail = null;
	}

	public Type getType() {
		return type;
	}

	public String getDetail() {
		return detail;
	}
}
