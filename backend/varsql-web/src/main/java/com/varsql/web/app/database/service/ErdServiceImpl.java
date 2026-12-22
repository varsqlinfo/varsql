package com.varsql.web.app.database.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.erd.ErdEntity;
import com.varsql.web.model.entity.erd.ErdHistoryEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.erd.ErdEntityRepository;
import com.varsql.web.repository.erd.ErdHistoryEntityRepository;
import com.varsql.web.repository.user.UserMgmtRepository;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * ERD 저장 / 이력.
 * 접속 db 하나에 ERD 하나(VTERD)를 두고, 저장할 때마다 바뀌기 전의 값을 VTERD_HISTORY 로 옮긴다.
 * ERD 값(json)의 모양은 화면이 정한다. 서버는 json 인지만 본다.
 */
@Service
@RequiredArgsConstructor
public class ErdServiceImpl extends AbstractService {

	private static final java.time.format.DateTimeFormatter DATE_FORMAT = java.time.format.DateTimeFormatter.ofPattern(VarsqlConstants.TIMESTAMP_FORMAT);

	private final ErdEntityRepository erdEntityRepository;

	private final ErdHistoryEntityRepository erdHistoryEntityRepository;

	private final UserMgmtRepository userMgmtRepository;

	/** 저장한 ERD. 없으면 item 이 null */
	public ResponseResult<?> findErd(String vconnid) {
		ErdEntity entity = erdEntityRepository.findByVconnid(vconnid);
		if(entity == null) {
			return ResponseResult.item(null);
		}
		Map<String, String> names = userNames(List.of(String.valueOf(entity.getUpdId()), String.valueOf(entity.getRegId())));
		Map<String, Object> item = info(entity.getVersion(), entity.getRegId(), entity.getRegDt(), entity.getUpdId(), entity.getUpdDt(), names);
		item.put("erdVal", entity.getErdVal());
		return ResponseResult.item(item);
	}

	/**
	 * 저장. version 은 화면이 읽어 간 버전(처음 저장이면 0)이다.
	 * 그 사이 다른 사람이 저장해 버전이 달라졌으면 덮어쓰지 않고 409 로 알린다.
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> saveErd(String vconnid, String erdVal, long version) {
		if(!isJsonObject(erdVal)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "erdVal is not valid json", ItemResponse.of("erdVal"));
		}

		ErdEntity entity = erdEntityRepository.findByVconnid(vconnid);
		long savedVersion = entity == null ? 0 : entity.getVersion();
		if(savedVersion != version) {
			Map<String, Object> current = new HashMap<>();
			current.put("version", savedVersion);
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "erd was changed by another user. saved version : " + savedVersion, ResponseResult.item(current).getBody());
		}

		if(entity == null) {
			entity = ErdEntity.builder().vconnid(vconnid).erdVal(erdVal).version(1).build();
		}else {
			// 바뀌기 전의 값을 이력으로
			erdHistoryEntityRepository.save(ErdHistoryEntity.builder()
				.vconnid(entity.getVconnid())
				.erdVal(entity.getErdVal())
				.version(entity.getVersion())
				.regId(entity.getRegId())
				.regDt(entity.getRegDt())
				.updId(entity.getUpdId())
				.updDt(entity.getUpdDt())
				.build());

			entity.setErdVal(erdVal);
			entity.setVersion(savedVersion + 1);
		}
		entity = erdEntityRepository.saveAndFlush(entity);

		Map<String, Object> item = new LinkedHashMap<>();
		item.put("version", entity.getVersion());
		return ResponseResult.item(item);
	}

	/** 이력 목록(최근 버전부터). ERD 값은 빼고 준다 */
	public ResponseResult<?> findHistories(String vconnid, SearchParameter searchParameter) {
		Page<ErdHistoryEntity> result = erdHistoryEntityRepository.findByVconnid(vconnid
				, VarsqlUtils.convertSearchInfoToPage(searchParameter, Sort.by(Sort.Order.desc("version"), Sort.Order.desc("histSeq"))));

		List<String> viewids = new ArrayList<>();
		result.getContent().forEach(item -> {
			viewids.add(String.valueOf(item.getUpdId()));
			viewids.add(String.valueOf(item.getRegId()));
		});
		Map<String, String> names = userNames(viewids);

		List<Map<String, Object>> list = result.getContent().stream().map(item -> {
			Map<String, Object> row = info(item.getVersion(), item.getRegId(), item.getRegDt(), item.getUpdId(), item.getUpdDt(), names);
			row.put("histSeq", item.getHistSeq());
			return row;
		}).collect(Collectors.toList());

		return VarsqlUtils.getResponseResult(list, result.getTotalElements(), searchParameter);
	}

	/** 이력 하나(ERD 값 포함). 다른 db 의 이력 번호는 없는 것으로 본다 */
	public ResponseResult<?> findHistory(String vconnid, long histSeq) {
		ErdHistoryEntity entity = erdHistoryEntityRepository.findByVconnidAndHistSeq(vconnid, histSeq);
		if(entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "erd history not found : " + histSeq);
		}
		Map<String, String> names = userNames(List.of(String.valueOf(entity.getUpdId()), String.valueOf(entity.getRegId())));
		Map<String, Object> item = info(entity.getVersion(), entity.getRegId(), entity.getRegDt(), entity.getUpdId(), entity.getUpdDt(), names);
		item.put("histSeq", entity.getHistSeq());
		item.put("erdVal", entity.getErdVal());
		return ResponseResult.item(item);
	}

	private Map<String, Object> info(long version, String regId, java.time.LocalDateTime regDt, String updId, java.time.LocalDateTime updDt, Map<String, String> names) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("version", version);
		item.put("regId", regId);
		item.put("regName", names.get(regId));
		item.put("regDt", regDt == null ? null : regDt.format(DATE_FORMAT));
		item.put("updId", updId);
		item.put("updName", names.get(updId));
		item.put("updDt", updDt == null ? null : updDt.format(DATE_FORMAT));
		return item;
	}

	/** viewid → 이름(아이디) */
	private Map<String, String> userNames(List<String> viewids) {
		Map<String, String> names = new HashMap<>();
		List<String> ids = viewids.stream().filter(id -> id != null && !"null".equals(id)).distinct().collect(Collectors.toList());
		if(ids.isEmpty()) {
			return names;
		}
		for(UserEntity user : userMgmtRepository.findByViewidIn(ids)) {
			names.put(user.getViewid(), user.getUname() + "(" + user.getUid() + ")");
		}
		return names;
	}

	private boolean isJsonObject(String value) {
		if(value == null || value.isBlank()) {
			return false;
		}
		try {
			return new ObjectMapper().readTree(value).isObject();
		}catch(Exception e) {
			return false;
		}
	}
}
