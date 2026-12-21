package com.varsql.web.repository.spec;

import java.util.ArrayList;
import java.util.List;

import org.apache.commons.lang3.StringUtils;
import org.springframework.data.jpa.domain.Specification;

import com.varsql.web.model.entity.ai.AiModelEntity;
import com.varsql.web.model.entity.ai.AiProviderEntity;

import jakarta.persistence.criteria.Predicate;

/**
 * AI Provider / Model 조회 조건
 */
public class AiSpec extends DefaultSpec {

	/** 검색어(코드 / 이름), 사용 여부(null 이면 전체) */
	public static Specification<AiProviderEntity> searchProvider(String keyword, Boolean enabledYn) {
		return (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			if (!StringUtils.isBlank(keyword)) {
				String like = contains(keyword.trim().toLowerCase());
				predicates.add(cb.or(cb.like(cb.lower(root.get(AiProviderEntity.PROVIDER_CODE)), like),
						cb.like(cb.lower(root.get(AiProviderEntity.PROVIDER_NAME)), like)));
			}
			if (enabledYn != null) {
				predicates.add(cb.equal(root.get(AiProviderEntity.ENABLED_YN), enabledYn));
			}
			return cb.and(predicates.toArray(new Predicate[0]));
		};
	}

	/** 같은 코드를 쓰는 다른 Provider(excludeId 는 뺀다) */
	public static Specification<AiProviderEntity> sameProviderCode(String providerCode, String excludeId) {
		return (root, query, cb) -> {
			Predicate same = cb.equal(root.get(AiProviderEntity.PROVIDER_CODE), providerCode);
			return StringUtils.isBlank(excludeId) ? same : cb.and(same, cb.notEqual(root.get(AiProviderEntity.PROVIDER_ID), excludeId));
		};
	}

	/** Provider(없으면 전체), 검색어(코드 / 이름), 사용 여부(null 이면 전체) */
	public static Specification<AiModelEntity> searchModel(String providerId, String keyword, Boolean enabledYn) {
		return (root, query, cb) -> {
			List<Predicate> predicates = new ArrayList<>();
			if (!StringUtils.isBlank(providerId)) {
				predicates.add(cb.equal(root.get(AiModelEntity.PROVIDER_ID), providerId));
			}
			if (!StringUtils.isBlank(keyword)) {
				String like = contains(keyword.trim().toLowerCase());
				predicates.add(cb.or(cb.like(cb.lower(root.get(AiModelEntity.MODEL_CODE)), like),
						cb.like(cb.lower(root.get(AiModelEntity.MODEL_NAME)), like)));
			}
			if (enabledYn != null) {
				predicates.add(cb.equal(root.get(AiModelEntity.ENABLED_YN), enabledYn));
			}
			return cb.and(predicates.toArray(new Predicate[0]));
		};
	}

	/** 같은 Provider 에서 같은 코드를 쓰는 다른 모델(excludeId 는 뺀다) */
	public static Specification<AiModelEntity> sameModelCode(String providerId, String modelCode, String excludeId) {
		return (root, query, cb) -> {
			Predicate same = cb.and(cb.equal(root.get(AiModelEntity.PROVIDER_ID), providerId), cb.equal(root.get(AiModelEntity.MODEL_CODE), modelCode));
			return StringUtils.isBlank(excludeId) ? same : cb.and(same, cb.notEqual(root.get(AiModelEntity.MODEL_ID), excludeId));
		};
	}

	/** 같은 Provider 의 다른 기본 모델 */
	public static Specification<AiModelEntity> otherDefaultModels(String providerId, String modelId) {
		return (root, query, cb) -> cb.and(cb.equal(root.get(AiModelEntity.PROVIDER_ID), providerId),
				cb.equal(root.get(AiModelEntity.DEFAULT_YN), true),
				cb.notEqual(root.get(AiModelEntity.MODEL_ID), modelId));
	}
}
