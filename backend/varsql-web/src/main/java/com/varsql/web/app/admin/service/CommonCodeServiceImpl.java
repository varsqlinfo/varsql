package com.varsql.web.app.admin.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.code.CommonCodeRequestDTO;
import com.varsql.web.model.entity.code.CommonCodeEntity;
import com.varsql.web.repository.code.CommonCodeRepository;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 공통코드(VTCODE) 관리.
 * 코드는 여러 단계로 둔다 : GRP_CODE_ID 가 상위 코드의 CODE_ID 이고 최상위는 ROOT.
 * 같은 상위 코드 안에서는 SORT_ORDER 순서로 보여 준다.
 */
@Service
@RequiredArgsConstructor
public class CommonCodeServiceImpl {

	private final CommonCodeRepository commonCodeRepository;

	/** 전체 코드(상위 코드, 순서 순). 화면이 트리와 목록을 이 목록으로 그린다 */
	public ResponseResult<?> list() {
		List<Map<String, Object>> list = commonCodeRepository.findAllByOrderByGrpCodeIdAscSortOrderAscCodeAsc().stream().map(CommonCodeServiceImpl::toItem).toList();
		return VarsqlUtils.getResponseResultItemList(list);
	}

	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> create(CommonCodeRequestDTO dto) {
		String grpCodeId = isBlank(dto.getGrpCodeId()) ? CommonCodeEntity.ROOT_ID : dto.getGrpCodeId().trim();
		if (!CommonCodeEntity.ROOT_ID.equals(grpCodeId) && !commonCodeRepository.existsById(grpCodeId)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "parent code not found : " + grpCodeId);
		}

		ResponseResult<?> duplicate = checkDuplicate(null, grpCodeId, dto);
		if (duplicate != null) return duplicate;

		CommonCodeEntity entity = new CommonCodeEntity();
		entity.setGrpCodeId(grpCodeId);
		// 새 코드는 그 상위 코드의 맨 뒤에 둔다
		entity.setSortOrder(commonCodeRepository.findAllByGrpCodeIdOrderBySortOrderAscCodeAsc(grpCodeId).stream()
				.mapToInt(item -> item.getSortOrder() == null ? 0 : item.getSortOrder()).max().orElse(0) + 1);
		apply(dto, entity);
		if (isBlank(dto.getCodeKey())) {
			// 코드 식별명을 비우면 CODE_ID 를 넣는다. CODE_ID 는 저장할 때 정해지므로 겹치지 않는 임시 값으로 넣었다가 바꾼다
			entity.setCodeKey(DaraclUtils.generateUUID());
			entity = commonCodeRepository.saveAndFlush(entity);
			entity.setCodeKey(entity.getCodeId());
		}
		return ResponseResult.item(toItem(commonCodeRepository.save(entity)));
	}

	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> update(String codeId, CommonCodeRequestDTO dto) {
		CommonCodeEntity entity = commonCodeRepository.findById(codeId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "code not found : " + codeId);
		}

		ResponseResult<?> duplicate = checkDuplicate(codeId, entity.getGrpCodeId(), dto);
		if (duplicate != null) return duplicate;

		apply(dto, entity);
		// 코드 식별명을 비우면 CODE_ID 를 넣는다
		if (isBlank(dto.getCodeKey())) entity.setCodeKey(codeId);
		return ResponseResult.item(toItem(commonCodeRepository.save(entity)));
	}

	/** 하위 코드가 있거나 시스템이 등록한 코드는 지우지 않는다 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> delete(String codeId) {
		CommonCodeEntity entity = commonCodeRepository.findById(codeId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "code not found : " + codeId);
		}
		if (entity.isSystemYn()) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "system code cannot be deleted : " + codeId);
		}
		if (commonCodeRepository.existsByGrpCodeId(codeId)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "code has child codes : " + codeId);
		}
		commonCodeRepository.delete(entity);
		return ResponseResult.item(1);
	}

	/**
	 * 같은 상위 코드 안의 순서를 바꾼다. codeIds 는 새 순서의 CODE_ID 목록이고,
	 * 그 상위 코드의 코드가 빠짐없이 한 번씩 들어 있어야 한다.
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> order(String grpCodeId, List<String> codeIds) {
		String parentId = isBlank(grpCodeId) ? CommonCodeEntity.ROOT_ID : grpCodeId.trim();
		List<CommonCodeEntity> children = commonCodeRepository.findAllByGrpCodeIdOrderBySortOrderAscCodeAsc(parentId);

		Set<String> requested = new LinkedHashSet<>(codeIds);
		Map<String, CommonCodeEntity> byId = new LinkedHashMap<>();
		children.forEach(item -> byId.put(item.getCodeId(), item));
		if (requested.size() != codeIds.size() || !requested.equals(byId.keySet())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "code list does not match : " + parentId);
		}

		List<CommonCodeEntity> changed = new ArrayList<>();
		int order = 1;
		for (String codeId : requested) {
			CommonCodeEntity entity = byId.get(codeId);
			if (entity.getSortOrder() == null || entity.getSortOrder() != order) {
				entity.setSortOrder(order);
				changed.add(entity);
			}
			order++;
		}
		commonCodeRepository.saveAll(changed);
		return ResponseResult.item(changed.size());
	}

	/** CODE_KEY 는 전체에서, CODE 는 같은 상위 코드 안에서 하나뿐이어야 한다. 비운 CODE_KEY 는 CODE_ID 가 되므로 보지 않는다 */
	private ResponseResult<?> checkDuplicate(String codeId, String grpCodeId, CommonCodeRequestDTO dto) {
		CommonCodeEntity sameKey = isBlank(dto.getCodeKey()) ? null : commonCodeRepository.findByCodeKey(dto.getCodeKey().trim());
		if (sameKey != null && !sameKey.getCodeId().equals(codeId)) {
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "code key already exists : " + dto.getCodeKey().trim());
		}
		CommonCodeEntity sameCode = commonCodeRepository.findByGrpCodeIdAndCode(grpCodeId, dto.getCode().trim());
		if (sameCode != null && !sameCode.getCodeId().equals(codeId)) {
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "code already exists : " + dto.getCode().trim());
		}
		return null;
	}

	private static void apply(CommonCodeRequestDTO dto, CommonCodeEntity entity) {
		entity.setCode(dto.getCode().trim());
		entity.setCodeName(dto.getCodeName());
		if (!isBlank(dto.getCodeKey())) entity.setCodeKey(dto.getCodeKey().trim());
		entity.setCodeDesc(dto.getCodeDesc());
		entity.setDataShort1(dto.getDataShort1());
		entity.setDataShort2(dto.getDataShort2());
		entity.setDataShort3(dto.getDataShort3());
		entity.setDataMid1(dto.getDataMid1());
		entity.setDataMid2(dto.getDataMid2());
		entity.setDataMid3(dto.getDataMid3());
		entity.setDataLong1(dto.getDataLong1());
		entity.setDataLong2(dto.getDataLong2());
		entity.setDataLong3(dto.getDataLong3());
		entity.setUseYn(!"N".equals(dto.getUseYn()));
	}

	private static Map<String, Object> toItem(CommonCodeEntity entity) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("codeId", entity.getCodeId());
		item.put("grpCodeId", entity.getGrpCodeId());
		item.put("code", entity.getCode());
		item.put("codeName", entity.getCodeName());
		item.put("codeKey", entity.getCodeKey());
		item.put("sortOrder", entity.getSortOrder());
		item.put("codeDesc", entity.getCodeDesc());
		item.put("dataShort1", entity.getDataShort1());
		item.put("dataShort2", entity.getDataShort2());
		item.put("dataShort3", entity.getDataShort3());
		item.put("dataMid1", entity.getDataMid1());
		item.put("dataMid2", entity.getDataMid2());
		item.put("dataMid3", entity.getDataMid3());
		item.put("dataLong1", entity.getDataLong1());
		item.put("dataLong2", entity.getDataLong2());
		item.put("dataLong3", entity.getDataLong3());
		item.put("useYn", entity.isUseYn() ? "Y" : "N");
		item.put("systemYn", entity.isSystemYn() ? "Y" : "N");
		item.put("updDt", entity.getUpdDt());
		return item;
	}

	private static boolean isBlank(String value) {
		return value == null || value.trim().isEmpty();
	}
}
