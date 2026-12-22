package com.varsql.web.app.admin.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.apache.commons.lang3.StringUtils;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.crypto.PasswordCryptionFactory;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.ai.AiModelRequestDTO;
import com.varsql.web.dto.ai.AiModelResponseDTO;
import com.varsql.web.dto.ai.AiProviderRequestDTO;
import com.varsql.web.dto.ai.AiProviderResponseDTO;
import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.model.entity.ai.AiProviderEntity;
import com.varsql.web.repository.ai.AiModelRepository;
import com.varsql.web.repository.ai.AiProviderRepository;
import com.varsql.web.repository.spec.AiSpec;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * AI 설정(VTAI_PROVIDER / VTAI_MODEL) 관리.
 * <ul>
 * <li>API Key 는 DB 비밀번호와 같은 방식으로 암호화해 저장하고 응답에 넣지 않는다. 수정할 때는 바꾸겠다고 한 경우에만 바꾼다.</li>
 * <li>모델이 남아 있는 Provider 는 지우지 않는다.</li>
 * <li>기본 모델은 Provider 마다 하나만 둔다(새로 지정하면 이전 기본 모델을 푼다). 기본 모델은 사용 안 함으로 둘 수 없다.</li>
 * <li>DB 에 FK / (PROVIDER_ID, MODEL_CODE) 유니크가 없어 Provider 존재와 모델 코드 중복을 여기서 확인한다.</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
public class AiMgmtServiceImpl extends AbstractService {

	private static final Sort PROVIDER_SORT = Sort.by(Sort.Direction.ASC, AiProviderEntity.SORT_ORDER)
			.and(Sort.by(Sort.Direction.ASC, AiProviderEntity.PROVIDER_NAME));

	private static final Sort MODEL_SORT = Sort.by(Sort.Direction.ASC, AiModelEntity.PROVIDER_ID)
			.and(Sort.by(Sort.Direction.ASC, AiModelEntity.SORT_ORDER))
			.and(Sort.by(Sort.Direction.ASC, AiModelEntity.MODEL_NAME));

	private static final ObjectMapper OPTIONS_MAPPER = new ObjectMapper();

	private final AiProviderRepository aiProviderRepository;

	private final AiModelRepository aiModelRepository;

	/* ---------------- Provider ---------------- */

	public ResponseResult<?> providerList(SearchParameter searchParameter, Boolean enabledYn) {
		Page<AiProviderEntity> result = aiProviderRepository.findAll(AiSpec.searchProvider(searchParameter.getKeyword(), enabledYn),
				VarsqlUtils.convertSearchInfoToPage(searchParameter, PROVIDER_SORT));
		List<AiProviderResponseDTO> list = result.stream().map(AiProviderResponseDTO::of).collect(Collectors.toList());
		return VarsqlUtils.getResponseResult(list, result.getTotalElements(), searchParameter);
	}

	public ResponseResult<?> providerNames() {
		return VarsqlUtils.getResponseResultItemList(aiProviderRepository.findAll(PROVIDER_SORT).stream()
				.map(AiProviderResponseDTO::of).collect(Collectors.toList()));
	}

	public ResponseResult<?> providerDetail(String providerId) {
		AiProviderEntity entity = aiProviderRepository.findById(providerId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai provider not found : " + providerId);
		}
		return VarsqlUtils.getResponseResultItemOne(AiProviderResponseDTO.of(entity));
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> saveProvider(AiProviderRequestDTO dto) {
		boolean isNew = StringUtils.isBlank(dto.getProviderId());
		AiProviderEntity entity;
		if (isNew) {
			entity = new AiProviderEntity();
		} else {
			entity = aiProviderRepository.findById(dto.getProviderId()).orElse(null);
			if (entity == null) {
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai provider not found : " + dto.getProviderId());
			}
		}

		if (aiProviderRepository.exists(AiSpec.sameProviderCode(dto.getProviderCode(), dto.getProviderId()))) {
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "ai provider code already exists : " + dto.getProviderCode());
		}

		entity.setProviderCode(dto.getProviderCode());
		entity.setProviderName(dto.getProviderName());
		entity.setApiBaseUrl(blankToNull(dto.getApiBaseUrl()));
		entity.setApiVersion(blankToNull(dto.getApiVersion()));
		entity.setEnabledYn(dto.isEnabledYn());
		entity.setDescription(dto.getDescription());
		// 정렬순서를 보내지 않으면 새 Provider 는 마지막, 수정은 그대로
		if (dto.getSortOrder() != null) {
			entity.setSortOrder(dto.getSortOrder());
		} else if (isNew) {
			Integer max = aiProviderRepository.findMaxSortOrder();
			entity.setSortOrder(max == null ? 1 : max + 1);
		}
		if (isNew || dto.isApiKeyChange()) {
			// 암호화 설정이 없거나 실패하면 예외로 저장을 멈춘다(평문으로 저장하지 않는다)
			entity.setApiKey(StringUtils.isBlank(dto.getApiKey()) ? null : PasswordCryptionFactory.getInstance().encrypt(dto.getApiKey()));
		}

		entity = aiProviderRepository.save(entity);
		return VarsqlUtils.getResponseResultItemOne(AiProviderResponseDTO.of(entity));
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> deleteProvider(String providerId) {
		AiProviderEntity entity = aiProviderRepository.findById(providerId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai provider not found : " + providerId);
		}
		long modelCount = aiModelRepository.countByProviderId(providerId);
		if (modelCount > 0) {
			return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN, null, "ai provider has models : " + modelCount);
		}
		aiProviderRepository.delete(entity);
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/* ---------------- Model ---------------- */

	public ResponseResult<?> modelList(String providerId, SearchParameter searchParameter, Boolean enabledYn) {
		Page<AiModelEntity> result = aiModelRepository.findAll(AiSpec.searchModel(providerId, searchParameter.getKeyword(), enabledYn),
				VarsqlUtils.convertSearchInfoToPage(searchParameter, MODEL_SORT));
		Map<String, String> providerNames = new HashMap<>();
		aiProviderRepository.findAllById(result.stream().map(AiModelEntity::getProviderId).collect(Collectors.toSet()))
				.forEach(provider -> providerNames.put(provider.getProviderId(), provider.getProviderName()));
		// STS(ECJ) 컴파일러가 람다의 반환 타입을 추론하지 못해 반복문으로 작성한다.
		List<AiModelResponseDTO> list = new ArrayList<>();
		for (AiModelEntity item : result.getContent()) {
			list.add(AiModelResponseDTO.of(item, providerNames.get(item.getProviderId())));
		}
		return VarsqlUtils.getResponseResult(list, result.getTotalElements(), searchParameter);
	}

	public ResponseResult<?> modelDetail(String modelId) {
		AiModelEntity entity = aiModelRepository.findById(modelId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai model not found : " + modelId);
		}
		return VarsqlUtils.getResponseResultItemOne(toModelDto(entity));
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> saveModel(AiModelRequestDTO dto) {
		boolean isNew = StringUtils.isBlank(dto.getModelId());
		AiModelEntity entity;
		if (isNew) {
			if (!aiProviderRepository.existsById(dto.getProviderId())) {
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai provider not found : " + dto.getProviderId());
			}
			entity = new AiModelEntity();
			entity.setProviderId(dto.getProviderId());
		} else {
			entity = aiModelRepository.findById(dto.getModelId()).orElse(null);
			if (entity == null) {
				return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai model not found : " + dto.getModelId());
			}
		}
		// 수정은 원래 Provider 기준으로 확인한다(요청의 providerId 는 쓰지 않는다)
		String providerId = entity.getProviderId();

		if (dto.isDefaultYn() && !dto.isEnabledYn()) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "default model must be enabled");
		}
		if (aiModelRepository.exists(AiSpec.sameModelCode(providerId, dto.getModelCode(), dto.getModelId()))) {
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "ai model code already exists : " + dto.getModelCode());
		}
		if (!isJsonObject(dto.getModelOptions())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "model options must be a json object");
		}

		entity.setModelCode(dto.getModelCode());
		entity.setModelName(dto.getModelName());
		entity.setDescription(dto.getDescription());
		entity.setEnabledYn(dto.isEnabledYn());
		entity.setDefaultYn(dto.isDefaultYn());
		entity.setSqlEnabledYn(dto.isSqlEnabledYn());
		entity.setSupportsStructuredOutputYn(dto.isSupportsStructuredOutputYn());
		if (dto.getSortOrder() != null) {
			entity.setSortOrder(dto.getSortOrder());
		} else if (isNew) {
			Integer max = aiModelRepository.findMaxSortOrder(providerId);
			entity.setSortOrder(max == null ? 1 : max + 1);
		}
		entity.setMaxOutputTokens(dto.getMaxOutputTokens());
		entity.setModelOptions(StringUtils.isBlank(dto.getModelOptions()) ? AiModelEntity.DEFAULT_MODEL_OPTIONS : dto.getModelOptions());
		entity.setRequestTimeoutMs(dto.getRequestTimeoutMs());

		entity = aiModelRepository.save(entity);

		// 기본 모델은 Provider 마다 하나
		if (entity.isDefaultYn()) {
			List<AiModelEntity> others = aiModelRepository.findAll(AiSpec.otherDefaultModels(providerId, entity.getModelId()));
			if (!others.isEmpty()) {
				others.forEach(other -> other.setDefaultYn(false));
				aiModelRepository.saveAll(others);
			}
		}
		return VarsqlUtils.getResponseResultItemOne(toModelDto(entity));
	}

	@Transactional(transactionManager = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Throwable.class)
	public ResponseResult<?> deleteModel(String modelId) {
		AiModelEntity entity = aiModelRepository.findById(modelId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "ai model not found : " + modelId);
		}
		aiModelRepository.delete(entity);
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	private AiModelResponseDTO toModelDto(AiModelEntity entity) {
		return AiModelResponseDTO.of(entity, aiProviderRepository.findById(entity.getProviderId()).map(AiProviderEntity::getProviderName).orElse(null));
	}

	/** 모델 옵션은 비어 있거나 JSON 객체여야 한다 */
	private static boolean isJsonObject(String modelOptions) {
		if (StringUtils.isBlank(modelOptions)) {
			return true;
		}
		try {
			JsonNode node = OPTIONS_MAPPER.readTree(modelOptions);
			return node != null && node.isObject();
		} catch (JsonProcessingException e) {
			return false;
		}
	}

	private static String blankToNull(String value) {
		return StringUtils.isBlank(value) ? null : value;
	}
}
