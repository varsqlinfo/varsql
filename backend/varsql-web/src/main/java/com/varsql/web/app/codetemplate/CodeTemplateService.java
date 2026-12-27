package com.varsql.web.app.codetemplate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.varsql.core.configuration.PreferencesDataFactory;
import com.varsql.web.constants.PreferencesConstants.PREFKEY;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.codetemplate.CodeTemplateEntity;
import com.varsql.web.model.entity.codetemplate.CodeTemplateGroupEntity;
import com.varsql.web.model.entity.user.UserDBPreferencesEntity;
import com.varsql.web.model.id.UserDBPreferencesID;
import com.varsql.web.repository.codetemplate.CodeTemplateGroupRepository;
import com.varsql.web.repository.codetemplate.CodeTemplateRepository;
import com.varsql.web.repository.user.UserDBPreferencesEntityRepository;

import lombok.RequiredArgsConstructor;

/**
 * 코드 생성 템플릿(객체 메뉴의 사용자 템플릿)을 범위별로 저장하고, 사용자에게 보일 값을 만든다.
 *
 * <ul>
 *   <li>SYSTEM(공통) : 모든 사용자에게 보인다. 저장한 것이 없으면 기본 템플릿(preferences/contextmenu/contextMenu.xml)을 쓴다.</li>
 *   <li>DB : 그 접속의 화면에서만 보인다.</li>
 *   <li>USER(개인) : 그 접속의 그 사용자에게만 보인다.</li>
 *   <li>보이는 값 = 공통 → DB → 개인 순으로 합친 것. 같은 이름의 메뉴는 뒤 범위의 것이 앞의 것을 대신한다.</li>
 * </ul>
 *
 * 예전에는 개인 설정(VTPREFERENCES, main.contextmenu.serviceobject) 한 줄에 모두 들어 있었다.
 * 그 값은 지우지 않고, 개인 템플릿을 새로 저장하기 전까지 개인 범위로 읽는다(기본 템플릿과 같은 메뉴는 뺀다).
 */
@Service
@RequiredArgsConstructor
public class CodeTemplateService {

	public static final String SCOPE_SYSTEM = "SYSTEM";
	public static final String SCOPE_DB = "DB";
	public static final String SCOPE_USER = "USER";

	/** 개인 템플릿을 새 테이블에 저장했다는 표시(VTPREFERENCES). 있으면 예전 개인 설정을 더 읽지 않는다 */
	private static final String MIGRATED_VALUE = "Y";

	private final CodeTemplateGroupRepository groupRepository;
	private final CodeTemplateRepository templateRepository;
	private final UserDBPreferencesEntityRepository preferencesRepository;

	/** 기본 템플릿(xml). 읽지 못하면 빈 배열 */
	public ArrayNode defaultGroups() {
		return CodeTemplateJson.parseLenient(PreferencesDataFactory.getInstance().getDefaultValue(PREFKEY.CONTEXTMENU_SERVICEOBJECT.key()));
	}

	/** 공통 템플릿을 저장한 적이 있는지(없으면 기본 템플릿을 쓴다) */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public boolean hasSystemGroups() {
		return !groupRepository.findByScopeTypeOrderBySortOrder(SCOPE_SYSTEM).isEmpty();
	}

	/** 공통 : 저장한 것, 없으면 기본 템플릿 */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public ArrayNode systemGroups() {
		List<CodeTemplateGroupEntity> groups = groupRepository.findByScopeTypeOrderBySortOrder(SCOPE_SYSTEM);
		return groups.isEmpty() ? defaultGroups() : toJson(groups);
	}

	/** 접속별 */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public ArrayNode dbGroups(String vconnid) {
		return toJson(groupRepository.findByScopeTypeAndVconnidOrderBySortOrder(SCOPE_DB, vconnid));
	}

	/** 개인. 새 테이블에 저장한 적이 없으면 예전 개인 설정에서 기본 템플릿과 같은 메뉴를 뺀 것 */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public ArrayNode userGroups(String vconnid, String viewid) {
		List<CodeTemplateGroupEntity> groups = groupRepository.findByScopeTypeAndVconnidAndViewidOrderBySortOrder(SCOPE_USER, vconnid, viewid);
		if (!groups.isEmpty() || MIGRATED_VALUE.equals(preference(vconnid, viewid, PREFKEY.CONTEXTMENU_MIGRATED.key()))) {
			return toJson(groups);
		}
		ArrayNode legacy = CodeTemplateJson.parseLenient(preference(vconnid, viewid, PREFKEY.CONTEXTMENU_SERVICEOBJECT.key()));
		return CodeTemplateJson.withoutSame(legacy, defaultGroups());
	}

	/** 사용자에게 보이는 값 : 공통 → DB → 개인 */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public String effectiveValue(String vconnid, String viewid) {
		return CodeTemplateJson.write(CodeTemplateJson.merge(systemGroups(), dbGroups(vconnid), userGroups(vconnid, viewid)));
	}

	/**
	 * 개인 설정 화면에 함께 보여 줄, 물려받는 메뉴(공통 / DB) 목록.
	 * 항목 : scope(SYSTEM / DB), name, templateCount. DB 에 같은 이름이 있으면 공통 것은 빠진다.
	 */
	@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
	public List<Map<String, Object>> inheritedGroups(String vconnid) {
		Map<String, Map<String, Object>> result = new LinkedHashMap<>();
		addInherited(result, SCOPE_SYSTEM, systemGroups());
		addInherited(result, SCOPE_DB, dbGroups(vconnid));
		return new ArrayList<>(result.values());
	}

	private void addInherited(Map<String, Map<String, Object>> result, String scope, ArrayNode groups) {
		for (JsonNode group : groups) {
			String name = CodeTemplateJson.text(group, CodeTemplateJson.NAME).trim();
			JsonNode templates = group.get(CodeTemplateJson.TEMPLATE_INFOS);
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("scope", scope);
			item.put("name", name);
			item.put("templateCount", templates != null && templates.isArray() ? templates.size() : 0);
			result.put(name, item);
		}
	}

	/** 공통 저장. 빈 목록을 저장하면 기본 템플릿으로 돌아간다 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public void saveSystem(String value) {
		replace(SCOPE_SYSTEM, null, null, groupRepository.findByScopeTypeOrderBySortOrder(SCOPE_SYSTEM), value);
	}

	/** 접속별 저장 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public void saveDb(String vconnid, String value) {
		replace(SCOPE_DB, vconnid, null, groupRepository.findByScopeTypeAndVconnidOrderBySortOrder(SCOPE_DB, vconnid), value);
	}

	/** 개인 저장. 예전 개인 설정(VTPREFERENCES)은 그대로 두고, 더 읽지 않도록 표시만 남긴다 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public void saveUser(String vconnid, String viewid, String value) {
		replace(SCOPE_USER, vconnid, viewid, groupRepository.findByScopeTypeAndVconnidAndViewidOrderBySortOrder(SCOPE_USER, vconnid, viewid), value);

		if (!MIGRATED_VALUE.equals(preference(vconnid, viewid, PREFKEY.CONTEXTMENU_MIGRATED.key()))) {
			preferencesRepository.save(UserDBPreferencesEntity.builder()
					.vconnid(vconnid).viewid(viewid).prefKey(PREFKEY.CONTEXTMENU_MIGRATED.key()).prefVal(MIGRATED_VALUE).build());
		}
	}

	/** 그 범위의 메뉴를 모두 지우고 새 값으로 넣는다 */
	private void replace(String scope, String vconnid, String viewid, List<CodeTemplateGroupEntity> existing, String value) {
		ArrayNode groups = CodeTemplateJson.parse(value);
		CodeTemplateJson.validate(groups);

		if (!existing.isEmpty()) {
			List<String> groupIds = existing.stream().map(CodeTemplateGroupEntity::getGroupId).toList();
			templateRepository.deleteAll(templateRepository.findByGroupIdInOrderBySortOrder(groupIds));
			groupRepository.deleteAll(existing);
			// 같은 트랜잭션에서 다시 넣기 전에 지운 것을 반영한다
			templateRepository.flush();
			groupRepository.flush();
		}

		List<CodeTemplateGroupEntity> groupRows = new ArrayList<>();
		List<CodeTemplateEntity> templateRows = new ArrayList<>();
		int groupOrder = 0;
		for (JsonNode group : groups) {
			CodeTemplateGroupEntity groupRow = new CodeTemplateGroupEntity();
			groupRow.setGroupId(newId());
			groupRow.setScopeType(scope);
			groupRow.setVconnid(vconnid);
			groupRow.setViewid(viewid);
			groupRow.setGroupName(CodeTemplateJson.text(group, CodeTemplateJson.NAME).trim());
			groupRow.setSortOrder(groupOrder++);
			groupRow.setExtraInfo(CodeTemplateJson.extraOf(group, CodeTemplateJson.NAME, CodeTemplateJson.TEMPLATE_INFOS));
			groupRows.add(groupRow);

			JsonNode templates = group.get(CodeTemplateJson.TEMPLATE_INFOS);
			if (templates == null || !templates.isArray()) {
				continue;
			}
			int templateOrder = 0;
			for (JsonNode template : templates) {
				CodeTemplateEntity templateRow = new CodeTemplateEntity();
				templateRow.setTemplateId(newId());
				templateRow.setGroupId(groupRow.getGroupId());
				templateRow.setTemplateName(CodeTemplateJson.text(template, CodeTemplateJson.NAME).trim());
				templateRow.setViewMode(CodeTemplateJson.viewMode(template));
				templateRow.setTemplateCont(CodeTemplateJson.text(template, CodeTemplateJson.MAIN));
				templateRow.setExtraInfo(CodeTemplateJson.extraOf(template, CodeTemplateJson.NAME, CodeTemplateJson.VIEW_MODE, CodeTemplateJson.MAIN));
				templateRow.setSortOrder(templateOrder++);
				templateRows.add(templateRow);
			}
		}
		groupRepository.saveAll(groupRows);
		templateRepository.saveAll(templateRows);
	}

	private ArrayNode toJson(List<CodeTemplateGroupEntity> groups) {
		ArrayNode result = CodeTemplateJson.emptyArray();
		if (groups.isEmpty()) {
			return result;
		}
		Map<String, ArrayNode> templatesByGroup = new LinkedHashMap<>();
		for (CodeTemplateGroupEntity group : groups) {
			ObjectNode node = CodeTemplateJson.object();
			node.put(CodeTemplateJson.NAME, group.getGroupName());
			templatesByGroup.put(group.getGroupId(), node.putArray(CodeTemplateJson.TEMPLATE_INFOS));
			CodeTemplateJson.putExtra(node, group.getExtraInfo());
			result.add(node);
		}
		for (CodeTemplateEntity template : templateRepository.findByGroupIdInOrderBySortOrder(templatesByGroup.keySet())) {
			ArrayNode templates = templatesByGroup.get(template.getGroupId());
			if (templates == null) {
				continue;
			}
			ObjectNode node = templates.addObject();
			node.put(CodeTemplateJson.NAME, template.getTemplateName());
			node.put(CodeTemplateJson.VIEW_MODE, template.getViewMode());
			// Oracle 은 빈 글을 null 로 저장한다
			node.put(CodeTemplateJson.MAIN, template.getTemplateCont() == null ? "" : template.getTemplateCont());
			CodeTemplateJson.putExtra(node, template.getExtraInfo());
		}
		return result;
	}

	private String preference(String vconnid, String viewid, String prefKey) {
		UserDBPreferencesID id = new UserDBPreferencesID();
		id.setVconnid(vconnid);
		id.setViewid(viewid);
		id.setPrefKey(prefKey);
		return preferencesRepository.findById(id).map(UserDBPreferencesEntity::getPrefVal).orElse(null);
	}

	private static String newId() {
		return UUID.randomUUID().toString().replace("-", "");
	}
}
