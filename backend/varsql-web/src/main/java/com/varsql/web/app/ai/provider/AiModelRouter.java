package com.varsql.web.app.ai.provider;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.UnaryOperator;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.crypto.PasswordCryptionFactory;
import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.repository.ai.AiModelRepository;
import com.varsql.web.repository.ai.AiProviderRepository;

/**
 * 모델 ID(VTAI_MODEL) 로 Provider(VTAI_PROVIDER) 를 찾아 호출한다.
 *
 * <ul>
 *   <li>모델과 Provider 가 사용 중이고, 모델이 SQL 용(SQL_ENABLED_YN)이며, Provider 에 주소와 API Key 가 있어야 쓴다.</li>
 *   <li>API Key 는 호출 직전에 복호화한다. 로그 / 응답에 내보내지 않는다.</li>
 *   <li>한도 초과(429) / 서버 오류(5xx) / 연결 실패는 한 번 더 시도한다. 인증 / 요청 오류 / 시간 초과는 다시 시도하지 않는다.</li>
 * </ul>
 */
@Service
public class AiModelRouter {

	private static final ObjectMapper MAPPER = new ObjectMapper();

	/** 모델에 값이 없을 때 쓰는 최대 출력 토큰 */
	private static final int DEFAULT_MAX_TOKENS = 4096;

	/** 한 번의 SQL 답에 쓰는 출력 토큰 상한(모델 값이 더 커도 여기까지만) */
	private static final int MAX_TOKENS_LIMIT = 16000;

	/** 모델에 값이 없을 때 쓰는 요청 제한 시간 */
	private static final int DEFAULT_TIMEOUT_MS = 90_000;

	private static final int MAX_TIMEOUT_MS = 240_000;

	private static final int RETRY_COUNT = 1;

	private final Logger logger = LoggerFactory.getLogger(AiModelRouter.class);

	private final AiModelRepository aiModelRepository;

	private final AiProviderRepository aiProviderRepository;

	private volatile AiHttpTransport transport;

	private final UnaryOperator<String> apiKeyDecryptor;

	@Autowired
	public AiModelRouter(AiModelRepository aiModelRepository, AiProviderRepository aiProviderRepository, AiHttpTransport transport) {
		this(aiModelRepository, aiProviderRepository, transport, encrypted -> PasswordCryptionFactory.getInstance().decrypt(encrypted));
	}

	public AiModelRouter(AiModelRepository aiModelRepository, AiProviderRepository aiProviderRepository, AiHttpTransport transport,
			UnaryOperator<String> apiKeyDecryptor) {
		this.aiModelRepository = aiModelRepository;
		this.aiProviderRepository = aiProviderRepository;
		this.transport = transport;
		this.apiKeyDecryptor = apiKeyDecryptor;
	}

	/** 호출 방식을 바꾼다(테스트에서 외부 호출을 막을 때 쓴다) */
	public void setTransport(AiHttpTransport transport) {
		this.transport = transport;
	}

	public AiHttpTransport getTransport() {
		return transport;
	}

	/** 화면 선택지 한 건 */
	public static class ModelOption {
		public final String value;
		public final String label;
		public final String providerCode;
		public final String providerName;
		public final boolean defaultModel;

		ModelOption(String value, String label, String providerCode, String providerName, boolean defaultModel) {
			this.value = value;
			this.label = label;
			this.providerCode = providerCode;
			this.providerName = providerName;
			this.defaultModel = defaultModel;
		}

		public String getValue() {
			return value;
		}

		public String getLabel() {
			return label;
		}

		public String getProviderCode() {
			return providerCode;
		}

		public String getProviderName() {
			return providerName;
		}

		public boolean isDefault() {
			return defaultModel;
		}
	}

	/** 지금 호출할 수 있는 SQL 용 모델(Provider 정렬 순서, 모델 정렬 순서) */
	public List<ModelOption> sqlModels() {
		Map<String, AiProviderEntity> providers = new HashMap<>();
		for (AiProviderEntity provider : aiProviderRepository.findAll()) {
			if (isCallable(provider)) {
				providers.put(provider.getProviderId(), provider);
			}
		}

		List<AiModelEntity> models = new ArrayList<>();
		for (AiModelEntity model : aiModelRepository.findAll()) {
			if (model.isEnabledYn() && model.isSqlEnabledYn() && providers.containsKey(model.getProviderId())) {
				models.add(model);
			}
		}
		models.sort(Comparator
				.comparing((AiModelEntity model) -> order(providers.get(model.getProviderId()).getSortOrder()))
				.thenComparing(model -> providers.get(model.getProviderId()).getProviderName(), Comparator.nullsLast(String::compareTo))
				.thenComparing(model -> order(model.getSortOrder()))
				.thenComparing(AiModelEntity::getModelName, Comparator.nullsLast(String::compareTo)));

		List<ModelOption> result = new ArrayList<>();
		boolean hasDefault = false;
		for (AiModelEntity model : models) {
			AiProviderEntity provider = providers.get(model.getProviderId());
			// 기본 모델은 목록에서 하나만(정렬 순서가 앞선 Provider 의 기본 모델)
			boolean isDefault = !hasDefault && model.isDefaultYn();
			hasDefault = hasDefault || isDefault;
			result.add(new ModelOption(model.getModelId(), model.getModelName(), provider.getProviderCode(), provider.getProviderName(), isDefault));
		}
		return result;
	}

	/** 모델 이름(지워진 모델이면 null) */
	public String modelName(String modelId) {
		if (isBlank(modelId)) {
			return null;
		}
		return aiModelRepository.findById(modelId).map(AiModelEntity::getModelName).orElse(null);
	}

	/**
	 * 모델을 호출한다.
	 *
	 * @throws AiProviderException 쓸 수 없는 모델(NOT_CONFIGURED) 이거나 호출 실패
	 */
	public AiChatClients.Result chat(String modelId, String system, List<AiChatClients.Message> messages, boolean jsonOutput) {
		AiModelEntity model = isBlank(modelId) ? null : aiModelRepository.findById(modelId).orElse(null);
		if (model == null || !model.isEnabledYn() || !model.isSqlEnabledYn()) {
			throw new AiProviderException(AiProviderException.Type.NOT_CONFIGURED, "ai model is not available");
		}
		AiProviderEntity provider = aiProviderRepository.findById(model.getProviderId()).orElse(null);
		if (!isCallable(provider)) {
			throw new AiProviderException(AiProviderException.Type.NOT_CONFIGURED, "ai provider is not available");
		}

		AiChatClients.Request request = new AiChatClients.Request();
		request.providerCode = provider.getProviderCode();
		request.baseUrl = provider.getApiBaseUrl();
		request.apiVersion = provider.getApiVersion();
		request.modelCode = model.getModelCode();
		request.system = system;
		request.messages = messages;
		request.maxTokens = Math.min(positive(model.getMaxOutputTokens(), DEFAULT_MAX_TOKENS), MAX_TOKENS_LIMIT);
		request.timeoutMs = Math.min(positive(model.getRequestTimeoutMs(), DEFAULT_TIMEOUT_MS), MAX_TIMEOUT_MS);
		request.jsonOutput = jsonOutput && model.isSupportsStructuredOutputYn();
		request.options = parseOptions(model.getModelOptions());
		try {
			request.apiKey = apiKeyDecryptor.apply(provider.getApiKey());
		} catch (RuntimeException e) {
			logger.error("ai api key decrypt fail. provider : {}", provider.getProviderCode());
			throw new AiProviderException(AiProviderException.Type.NOT_CONFIGURED, "ai provider api key is invalid");
		}
		if (isBlank(request.apiKey)) {
			throw new AiProviderException(AiProviderException.Type.NOT_CONFIGURED, "ai provider api key is empty");
		}

		AiProviderException last = null;
		for (int attempt = 0; attempt <= RETRY_COUNT; attempt++) {
			try {
				return AiChatClients.chat(transport, request);
			} catch (AiProviderException e) {
				last = e;
				// Provider 가 준 오류 본문은 로그에만 남긴다(API Key 는 본문에 없다)
				logger.warn("ai call fail. provider : {}, model : {}, type : {}, attempt : {}, message : {}, detail : {}",
						provider.getProviderCode(), model.getModelCode(), e.getType(), attempt, e.getMessage(), abbreviate(e.getDetail()));
				if (!e.getType().retryable()) {
					break;
				}
			}
		}
		throw last;
	}

	private boolean isCallable(AiProviderEntity provider) {
		return provider != null && provider.isEnabledYn() && !isBlank(provider.getProviderCode())
				&& !isBlank(provider.getApiBaseUrl()) && !isBlank(provider.getApiKey());
	}

	private JsonNode parseOptions(String options) {
		if (isBlank(options)) {
			return null;
		}
		try {
			JsonNode node = MAPPER.readTree(options);
			return node.isObject() && node.size() > 0 ? node : null;
		} catch (Exception e) {
			return null;
		}
	}

	private static int order(Integer value) {
		return value == null ? Integer.MAX_VALUE : value;
	}

	private static int positive(Integer value, int defaultValue) {
		return value == null || value <= 0 ? defaultValue : value;
	}

	private static boolean isBlank(String value) {
		return value == null || value.trim().isEmpty();
	}

	private static String abbreviate(String value) {
		if (value == null) {
			return "";
		}
		return value.length() > 1000 ? value.substring(0, 1000) + "..." : value;
	}
}
