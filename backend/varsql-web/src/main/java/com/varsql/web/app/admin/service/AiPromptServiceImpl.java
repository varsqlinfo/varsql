package com.varsql.web.app.admin.service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.apache.commons.lang3.StringUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.varsql.web.app.ai.sql.AiSqlPrompts;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.ai.AiPromptRequestDTO;
import com.varsql.web.dto.ai.AiPromptResponseDTO;
import com.varsql.web.dto.ai.AiPromptVersionResponseDTO;
import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.model.entity.ai.AiPromptEntity;
import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.model.entity.ai.AiPromptVersionEntity;
import com.varsql.web.model.id.AiPromptVersionID;
import com.varsql.web.repository.ai.AiModelRepository;
import com.varsql.web.repository.ai.AiPromptRepository;
import com.varsql.web.repository.ai.AiProviderRepository;
import com.varsql.web.repository.ai.AiPromptVersionRepository;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;

/**
 * AI 프롬프트(VTAI_PROMPT / VTAI_PROMPT_VERSION) 관리.
 *
 * <ul>
 *   <li>저장할 때마다 내용이 바뀌었으면 새 버전을 쌓는다. 버전은 지우지 않는다.</li>
 *   <li>SQL 생성에는 "사용(Y)" 이고 게시한 버전이 있는 프롬프트의 게시 버전을 쓴다.
 *       적용 대상(PROVIDER_ID / MODEL_ID)이 요청 모델과 맞는 것 중에서 모델 지정 &gt; Provider 지정 &gt; 전체 순으로 고른다.
 *       종류 + 적용 대상마다 사용(Y)은 하나만 둔다. 맞는 프롬프트가 없는 종류는 기본값(resources/ai/sql-prompt_{언어}.md)을 쓴다.</li>
 *   <li>공통(common) 프롬프트는 구역 / labels / 자리표시자가 모두 있어야 저장할 수 있다.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class AiPromptServiceImpl implements AiSqlPrompts.Overrides {

	private final Logger logger = LoggerFactory.getLogger(AiPromptServiceImpl.class);

	private static final ObjectMapper MAPPER = new ObjectMapper();

	/** 목록에 보여 주는 종류 순서 */
	public static final List<String> PROMPT_TYPES;
	static {
		List<String> types = new ArrayList<>();
		types.add(AiSqlPrompts.TYPE_COMMON);
		types.addAll(AiSqlPrompts.TYPE_SECTIONS.keySet());
		PROMPT_TYPES = List.copyOf(types);
	}

	private final AiPromptRepository aiPromptRepository;

	private final AiPromptVersionRepository aiPromptVersionRepository;

	private final AiProviderRepository aiProviderRepository;

	private final AiModelRepository aiModelRepository;

	@PostConstruct
	void register() {
		AiSqlPrompts.setOverrides(this);
	}

	/* ---------------- SQL 생성에서 쓰는 내용 ---------------- */

	@Override
	public String content(String type, String language, String modelId) {
		try {
			String providerId = null;
			if (StringUtils.isNotBlank(modelId)) {
				providerId = aiModelRepository.findById(modelId).map(AiModelEntity::getProviderId).orElse(null);
			}
			final String requestProviderId = providerId;
			// 적용 대상이 맞는 것만, 모델 지정 > Provider 지정 > 전체 순으로
			List<AiPromptEntity> candidates = aiPromptRepository.findByPromptTypeAndUseYn(type, true).stream()
					.filter((item) -> scopeRank(item, requestProviderId, modelId) > 0)
					.sorted(Comparator.comparingInt((AiPromptEntity item) -> -scopeRank(item, requestProviderId, modelId)))
					.collect(Collectors.toList());
			for (AiPromptEntity prompt : candidates) {
				if (prompt.getPublishedVersion() == null || prompt.getPublishedVersion() < 1) continue;
				AiPromptVersionEntity version = aiPromptVersionRepository.findById(new AiPromptVersionID(prompt.getPromptId(), prompt.getPublishedVersion())).orElse(null);
				if (version == null) continue;
				String text = contents(version.getPromptConfig()).get(language);
				if (StringUtils.isNotBlank(text)) return text;
			}
		} catch (RuntimeException e) {
			// 테이블이 아직 없거나 읽지 못하면 기본값을 쓴다
			logger.warn("ai prompt read fail. type : {}, message : {}", type, e.getMessage());
		}
		return null;
	}

	/**
	 * 프롬프트의 적용 대상이 요청 모델과 얼마나 맞는지.
	 *
	 * @return 3 : 모델 지정이 같다, 2 : Provider 지정이 같다, 1 : 전체, 0 : 다른 모델 / Provider 의 것(쓰지 않는다)
	 */
	static int scopeRank(AiPromptEntity prompt, String providerId, String modelId) {
		if (StringUtils.isNotBlank(prompt.getModelId())) {
			return prompt.getModelId().equals(modelId) ? 3 : 0;
		}
		if (StringUtils.isNotBlank(prompt.getProviderId())) {
			return prompt.getProviderId().equals(providerId) ? 2 : 0;
		}
		return 1;
	}

	/* ---------------- 관리 ---------------- */

	public ResponseResult<?> list(String keyword, String promptType) {
		String word = StringUtils.isBlank(keyword) ? null : keyword.trim().toLowerCase();
		List<AiPromptResponseDTO> list = aiPromptRepository.findAll().stream()
				.filter((item) -> StringUtils.isBlank(promptType) || promptType.equals(item.getPromptType()))
				.filter((item) -> word == null || StringUtils.defaultString(item.getPromptName()).toLowerCase().contains(word)
						|| StringUtils.defaultString(item.getDescription()).toLowerCase().contains(word))
				.sorted(Comparator.comparingInt((AiPromptEntity item) -> typeOrder(item.getPromptType()))
						.thenComparing((AiPromptEntity item) -> item.isUseYn() ? 0 : 1)
						.thenComparing(AiPromptEntity::getPromptName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
				.map((item) -> AiPromptResponseDTO.of(item, null))
				.collect(Collectors.toList());
		// 적용 대상 이름
		Map<String, String> providerNames = aiProviderRepository.findAll().stream()
				.collect(Collectors.toMap(AiProviderEntity::getProviderId, (item) -> StringUtils.defaultString(item.getProviderName()), (a, b) -> a));
		Map<String, String> modelNames = aiModelRepository.findAll().stream()
				.collect(Collectors.toMap(AiModelEntity::getModelId, (item) -> StringUtils.defaultString(item.getModelName()), (a, b) -> a));
		for (AiPromptResponseDTO item : list) {
			if (item.getProviderId() != null) item.setProviderName(providerNames.get(item.getProviderId()));
			if (item.getModelId() != null) item.setModelName(modelNames.get(item.getModelId()));
		}
		return VarsqlUtils.getResponseResultItemList(list);
	}

	public ResponseResult<?> detail(String promptId) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		if (entity == null) {
			return notFound(promptId);
		}
		return VarsqlUtils.getResponseResultItemOne(AiPromptResponseDTO.of(entity, contents(entity.getPromptConfig())));
	}

	/** 기본값(resources/ai/sql-prompt_{언어}.md)의 내용. 새로 만들 때와 "기본값 불러오기" 에 쓴다 */
	public ResponseResult<?> defaults(String promptType) {
		if (!PROMPT_TYPES.contains(promptType)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "unknown prompt type : " + promptType);
		}
		Map<String, String> contents = new LinkedHashMap<>();
		for (String language : AiSqlPrompts.PROMPT_LANGUAGES) {
			contents.put(language, AiSqlPrompts.defaultContent(promptType, language));
		}
		return VarsqlUtils.getResponseResultItemOne(contents);
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> save(AiPromptRequestDTO dto) {
		boolean isNew = StringUtils.isBlank(dto.getPromptId());
		AiPromptEntity entity;
		if (isNew) {
			if (!PROMPT_TYPES.contains(dto.getPromptType())) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "unknown prompt type : " + dto.getPromptType());
			}
			entity = new AiPromptEntity();
			entity.setPromptId(java.util.UUID.randomUUID().toString().replace("-", ""));
			entity.setPromptType(dto.getPromptType());
			entity.setCurrentVersion(0);
			entity.setPublishedVersion(0);
		} else {
			entity = aiPromptRepository.findById(dto.getPromptId()).orElse(null);
			if (entity == null) {
				return notFound(dto.getPromptId());
			}
		}

		Map<String, String> contents;
		try {
			contents = requestContents(dto.getContents());
		} catch (IllegalArgumentException e) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, e.getMessage());
		}
		String invalid = validateContents(entity.getPromptType(), contents);
		if (invalid != null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, invalid);
		}

		entity.setPromptName(dto.getPromptName().trim());
		entity.setDescription(StringUtils.isBlank(dto.getDescription()) ? null : dto.getDescription());
		entity.setUseYn(dto.isUseYn());

		// 적용 대상 : 모델을 고르면 Provider 는 그 모델의 것으로 맞춘다
		String providerId = StringUtils.isBlank(dto.getProviderId()) ? null : dto.getProviderId();
		String modelId = StringUtils.isBlank(dto.getModelId()) ? null : dto.getModelId();
		if (modelId != null) {
			AiModelEntity model = aiModelRepository.findById(modelId).orElse(null);
			if (model == null) {
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai model not found : " + modelId);
			}
			providerId = model.getProviderId();
		} else if (providerId != null && !aiProviderRepository.existsById(providerId)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai provider not found : " + providerId);
		}
		entity.setProviderId(providerId);
		entity.setModelId(modelId);

		// 내용이 바뀌었을 때만 새 버전을 쌓는다
		boolean changed = isNew || !contents.equals(contents(entity.getPromptConfig()));
		if (changed) {
			String config = toConfig(contents);
			entity.setCurrentVersion(entity.getCurrentVersion() + 1);
			entity.setPromptConfig(config);
			addVersion(entity, isNew ? AiPromptVersionEntity.ACTION_CREATE : AiPromptVersionEntity.ACTION_SAVE, config);
		}
		if (dto.isPublish()) {
			publishVersion(entity, entity.getCurrentVersion());
		}
		if (entity.isUseYn()) {
			useOnlyThis(entity);
		}
		entity = aiPromptRepository.save(entity);
		AiSqlPrompts.reload();
		return VarsqlUtils.getResponseResultItemOne(AiPromptResponseDTO.of(entity, contents));
	}

	/** 게시 : version 을 주지 않으면 마지막으로 저장한 버전 */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> publish(String promptId, Integer version) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		if (entity == null) {
			return notFound(promptId);
		}
		int target = version == null ? entity.getCurrentVersion() : version;
		if (!publishVersion(entity, target)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai prompt version not found : " + target);
		}
		entity = aiPromptRepository.save(entity);
		AiSqlPrompts.reload();
		return VarsqlUtils.getResponseResultItemOne(AiPromptResponseDTO.of(entity, contents(entity.getPromptConfig())));
	}

	public ResponseResult<?> versions(String promptId) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		if (entity == null) {
			return notFound(promptId);
		}
		List<AiPromptVersionResponseDTO> list = aiPromptVersionRepository.findByPromptIdOrderByVersionDesc(promptId).stream()
				.map((item) -> AiPromptVersionResponseDTO.of(item, entity.getCurrentVersion(), entity.getPublishedVersion(), null))
				.collect(Collectors.toList());
		return VarsqlUtils.getResponseResultItemList(list);
	}

	public ResponseResult<?> version(String promptId, int version) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		AiPromptVersionEntity item = entity == null ? null : aiPromptVersionRepository.findById(new AiPromptVersionID(promptId, version)).orElse(null);
		if (item == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai prompt version not found : " + promptId + " / " + version);
		}
		return VarsqlUtils.getResponseResultItemOne(
				AiPromptVersionResponseDTO.of(item, entity.getCurrentVersion(), entity.getPublishedVersion(), contents(item.getPromptConfig())));
	}

	/** 이전 버전의 내용으로 새 버전을 만든다(게시는 따로 한다) */
	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> restore(String promptId, int version) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		AiPromptVersionEntity item = entity == null ? null : aiPromptVersionRepository.findById(new AiPromptVersionID(promptId, version)).orElse(null);
		if (item == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai prompt version not found : " + promptId + " / " + version);
		}
		Map<String, String> contents = contents(item.getPromptConfig());
		if (!contents.equals(contents(entity.getPromptConfig()))) {
			entity.setCurrentVersion(entity.getCurrentVersion() + 1);
			entity.setPromptConfig(item.getPromptConfig());
			addVersion(entity, AiPromptVersionEntity.ACTION_RESTORE, item.getPromptConfig());
			entity = aiPromptRepository.save(entity);
		}
		return VarsqlUtils.getResponseResultItemOne(AiPromptResponseDTO.of(entity, contents));
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> delete(String promptId) {
		AiPromptEntity entity = aiPromptRepository.findById(promptId).orElse(null);
		if (entity == null) {
			return notFound(promptId);
		}
		aiPromptVersionRepository.deleteByPromptId(promptId);
		aiPromptRepository.delete(entity);
		AiSqlPrompts.reload();
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/* ---------------- 내부 ---------------- */

	private void addVersion(AiPromptEntity entity, String action, String config) {
		AiPromptVersionEntity version = new AiPromptVersionEntity();
		version.setPromptId(entity.getPromptId());
		version.setVersion(entity.getCurrentVersion());
		version.setVersionAction(action);
		version.setPromptConfig(config);
		version.setRegId(SecurityUtil.userViewId());
		version.setRegDt(LocalDateTime.now());
		aiPromptVersionRepository.save(version);
	}

	private boolean publishVersion(AiPromptEntity entity, int target) {
		AiPromptVersionEntity version = aiPromptVersionRepository.findById(new AiPromptVersionID(entity.getPromptId(), target)).orElse(null);
		if (version == null) {
			return false;
		}
		version.setPublishedId(SecurityUtil.userViewId());
		version.setPublishedDt(LocalDateTime.now());
		aiPromptVersionRepository.save(version);
		entity.setPublishedVersion(target);
		return true;
	}

	/** 종류와 적용 대상(Provider / 모델)이 같은 다른 프롬프트는 사용 안 함으로 바꾼다 */
	private void useOnlyThis(AiPromptEntity entity) {
		for (AiPromptEntity other : aiPromptRepository.findByPromptType(entity.getPromptType())) {
			boolean sameScope = Objects.equals(StringUtils.trimToNull(other.getProviderId()), entity.getProviderId())
					&& Objects.equals(StringUtils.trimToNull(other.getModelId()), entity.getModelId());
			if (sameScope && !other.getPromptId().equals(entity.getPromptId()) && other.isUseYn()) {
				other.setUseYn(false);
				aiPromptRepository.save(other);
			}
		}
	}

	/** 요청의 contents(json 객체 문자열) → 언어별 내용. 지원하는 언어만 받고 빈 내용은 뺀다 */
	static Map<String, String> requestContents(String json) {
		JsonNode root;
		try {
			root = MAPPER.readTree(json);
		} catch (Exception e) {
			throw new IllegalArgumentException("contents is not json");
		}
		if (root == null || !root.isObject()) {
			throw new IllegalArgumentException("contents is not json object");
		}
		Map<String, String> contents = new LinkedHashMap<>();
		for (String language : AiSqlPrompts.PROMPT_LANGUAGES) {
			String text = root.path(language).asText("").replace("\r\n", "\n").trim();
			if (!text.isEmpty()) {
				contents.put(language, text + "\n");
			}
		}
		return contents;
	}

	/** @return 문제가 없으면 null, 있으면 사유 */
	static String validateContents(String promptType, Map<String, String> contents) {
		if (contents.isEmpty()) {
			return "contents is empty";
		}
		if (AiSqlPrompts.TYPE_COMMON.equals(promptType)) {
			for (Map.Entry<String, String> entry : contents.entrySet()) {
				String invalid = AiSqlPrompts.validateCommon(entry.getValue());
				if (invalid != null) {
					return "[" + entry.getKey() + "] " + invalid;
				}
			}
		}
		return null;
	}

	/** PROMPT_CONFIG(json) → 언어별 내용. 읽을 수 없으면 빈 값 */
	static Map<String, String> contents(String config) {
		Map<String, String> contents = new LinkedHashMap<>();
		if (StringUtils.isBlank(config)) {
			return contents;
		}
		try {
			JsonNode node = MAPPER.readTree(config).path("contents");
			for (String language : AiSqlPrompts.PROMPT_LANGUAGES) {
				String text = node.path(language).asText("");
				if (!text.isEmpty()) {
					contents.put(language, text);
				}
			}
		} catch (Exception e) {
			// 빈 값
		}
		return contents;
	}

	static String toConfig(Map<String, String> contents) {
		ObjectNode root = MAPPER.createObjectNode();
		ObjectNode node = root.putObject("contents");
		contents.forEach(node::put);
		return root.toString();
	}

	private static int typeOrder(String type) {
		int index = PROMPT_TYPES.indexOf(type);
		return index < 0 ? PROMPT_TYPES.size() : index;
	}

	private static ResponseResult<?> notFound(String promptId) {
		return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai prompt not found : " + promptId);
	}
}
