package com.varsql.web.app.codetemplate;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

/**
 * 코드 생성 템플릿 값(json)을 다룬다. 화면과 주고받는 모양은 기존 설정(main.contextmenu.serviceobject)과 같다.
 * <pre>[{ "name": 메뉴, "templateInfos": [{ "name": 하위 메뉴, "viewMode": "editor" | "dialog", "main": 템플릿, ... }], ... }]</pre>
 */
public final class CodeTemplateJson {

	public static final String NAME = "name";
	public static final String TEMPLATE_INFOS = "templateInfos";
	public static final String VIEW_MODE = "viewMode";
	public static final String MAIN = "main";

	/** 이름(메뉴 / 하위 메뉴) 최대 길이. 컬럼 크기와 같다 */
	public static final int MAX_NAME_LENGTH = 250;
	/** 한 범위에 둘 수 있는 메뉴 수 */
	public static final int MAX_GROUPS = 100;
	/** 메뉴 하나에 둘 수 있는 하위 메뉴 수 */
	public static final int MAX_TEMPLATES = 100;

	private static final ObjectMapper MAPPER = new ObjectMapper();

	private CodeTemplateJson() {
	}

	/** 값이 틀렸을 때. message 는 화면에 그대로 보여 줄 수 있는 이유(영문) */
	public static class InvalidValueException extends RuntimeException {
		private static final long serialVersionUID = 1L;

		public InvalidValueException(String message) {
			super(message);
		}
	}

	public static ArrayNode emptyArray() {
		return MAPPER.createArrayNode();
	}

	public static ObjectNode object() {
		return MAPPER.createObjectNode();
	}

	public static String write(JsonNode node) {
		try {
			return MAPPER.writeValueAsString(node);
		} catch (JsonProcessingException e) {
			throw new IllegalStateException(e);
		}
	}

	/** 메뉴 배열로 읽는다. 빈 값은 빈 배열. 배열이 아니거나 json 이 아니면 InvalidValueException */
	public static ArrayNode parse(String value) {
		if (value == null || value.isBlank()) {
			return emptyArray();
		}
		JsonNode node;
		try {
			node = MAPPER.readTree(value);
		} catch (JsonProcessingException e) {
			throw new InvalidValueException("invalid json");
		}
		if (node == null || !node.isArray()) {
			throw new InvalidValueException("menu list must be an array");
		}
		return (ArrayNode) node;
	}

	/** 읽되, 틀린 값은 빈 배열로 본다(저장돼 있던 값을 읽을 때) */
	public static ArrayNode parseLenient(String value) {
		try {
			return parse(value);
		} catch (InvalidValueException e) {
			return emptyArray();
		}
	}

	/** 화면이 모르는 속성(known 밖의 것)을 json 으로. 없으면 null */
	public static String extraOf(JsonNode node, String... known) {
		ObjectNode extra = object();
		for (Iterator<Map.Entry<String, JsonNode>> it = node.fields(); it.hasNext();) {
			Map.Entry<String, JsonNode> entry = it.next();
			boolean skip = false;
			for (String key : known) {
				skip = skip || key.equals(entry.getKey());
			}
			if (!skip) {
				extra.set(entry.getKey(), entry.getValue());
			}
		}
		return extra.isEmpty() ? null : write(extra);
	}

	/** extraOf 로 떼어 둔 속성을 다시 붙인다 */
	public static void putExtra(ObjectNode target, String extraInfo) {
		if (extraInfo == null || extraInfo.isBlank()) {
			return;
		}
		try {
			JsonNode extra = MAPPER.readTree(extraInfo);
			if (extra != null && extra.isObject()) {
				for (Iterator<Map.Entry<String, JsonNode>> it = extra.fields(); it.hasNext();) {
					Map.Entry<String, JsonNode> entry = it.next();
					if (!target.has(entry.getKey())) {
						target.set(entry.getKey(), entry.getValue());
					}
				}
			}
		} catch (JsonProcessingException e) {
			// 깨진 부가 속성은 버린다(이름 / 템플릿은 그대로 쓴다)
		}
	}

	public static String text(JsonNode node, String field) {
		JsonNode value = node == null ? null : node.get(field);
		return value == null || value.isNull() ? "" : value.asText("");
	}

	/**
	 * 저장할 값을 검사한다 : 메뉴는 객체이고 이름이 있어야 하며, 같은 범위 안에서 메뉴 이름이 겹치면 안 된다
	 * (이름으로 범위끼리 덮어쓰므로). 하위 메뉴도 이름이 있어야 한다.
	 */
	public static void validate(ArrayNode groups) {
		if (groups.size() > MAX_GROUPS) {
			throw new InvalidValueException("too many menus (max " + MAX_GROUPS + ")");
		}
		List<String> names = new ArrayList<>();
		for (JsonNode group : groups) {
			if (!group.isObject()) {
				throw new InvalidValueException("menu must be an object");
			}
			String name = text(group, NAME).trim();
			checkName(name, "menu");
			if (names.contains(name)) {
				throw new InvalidValueException("duplicate menu name : " + name);
			}
			names.add(name);

			JsonNode templates = group.get(TEMPLATE_INFOS);
			if (templates == null || templates.isNull()) {
				continue;
			}
			if (!templates.isArray()) {
				throw new InvalidValueException("templateInfos must be an array : " + name);
			}
			if (templates.size() > MAX_TEMPLATES) {
				throw new InvalidValueException("too many sub menus (max " + MAX_TEMPLATES + ") : " + name);
			}
			for (JsonNode template : templates) {
				if (!template.isObject()) {
					throw new InvalidValueException("sub menu must be an object : " + name);
				}
				checkName(text(template, NAME).trim(), "sub menu");
			}
		}
	}

	private static void checkName(String name, String target) {
		if (name.isEmpty()) {
			throw new InvalidValueException(target + " name is required");
		}
		if (name.length() > MAX_NAME_LENGTH) {
			throw new InvalidValueException(target + " name is too long (max " + MAX_NAME_LENGTH + ")");
		}
	}

	/**
	 * 범위를 합친다. 앞의 것부터 놓고(공통 → DB → 개인), 뒤 범위에 같은 이름의 메뉴가 있으면 그 자리의 메뉴를 뒤 범위의 것으로 바꾼다.
	 * 이름이 없던 메뉴는 뒤에 붙인다.
	 */
	public static ArrayNode merge(ArrayNode... scopes) {
		Map<String, JsonNode> merged = new LinkedHashMap<>();
		for (ArrayNode scope : scopes) {
			if (scope == null) {
				continue;
			}
			for (JsonNode group : scope) {
				if (group.isObject()) {
					merged.put(text(group, NAME).trim(), group);
				}
			}
		}
		ArrayNode result = emptyArray();
		merged.values().forEach(result::add);
		return result;
	}

	/** 두 메뉴가 같은 내용인지(이름, 하위 메뉴의 이름 / 보기 방식 / 템플릿. 템플릿은 앞뒤 공백과 줄바꿈 표기를 무시한다) */
	public static boolean sameGroup(JsonNode a, JsonNode b) {
		if (!text(a, NAME).trim().equals(text(b, NAME).trim())) {
			return false;
		}
		JsonNode left = a.get(TEMPLATE_INFOS);
		JsonNode right = b.get(TEMPLATE_INFOS);
		int leftSize = left == null || !left.isArray() ? 0 : left.size();
		int rightSize = right == null || !right.isArray() ? 0 : right.size();
		if (leftSize != rightSize) {
			return false;
		}
		for (int i = 0; i < leftSize; i++) {
			JsonNode x = left.get(i);
			JsonNode y = right.get(i);
			if (!text(x, NAME).trim().equals(text(y, NAME).trim()) || !viewMode(x).equals(viewMode(y)) || !normalize(text(x, MAIN)).equals(normalize(text(y, MAIN)))) {
				return false;
			}
		}
		return true;
	}

	/** dialog 가 아니면 editor */
	public static String viewMode(JsonNode template) {
		return "dialog".equals(text(template, VIEW_MODE)) ? "dialog" : "editor";
	}

	private static String normalize(String value) {
		return value.replace("\r\n", "\n").replace('\r', '\n').strip();
	}

	/** base 의 메뉴와 내용이 같은 메뉴를 뺀다(예전 개인 설정에 복사돼 있던 기본 메뉴를 걸러 낸다) */
	public static ArrayNode withoutSame(ArrayNode groups, ArrayNode base) {
		ArrayNode result = emptyArray();
		for (JsonNode group : groups) {
			if (!group.isObject()) {
				continue;
			}
			boolean same = false;
			for (JsonNode other : base) {
				same = same || sameGroup(group, other);
			}
			if (!same) {
				result.add(group);
			}
		}
		return result;
	}
}
