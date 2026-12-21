package com.varsql.web.util;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.validation.BeanPropertyBindingResult;
import org.springframework.validation.FieldError;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.DaraclUtils;
import com.daracl.common.utils.HttpUtils;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.common.code.VarsqlAppCode;

/**
 * daracl-common ResponseResult({header, body}) 응답 형식 확인.
 * 프론트(React, 기존 JSP 호환 처리)가 이 형식에 의존하므로 형식이 바뀌면 이 테스트가 깨져야 한다.
 */
class VarsqlUtilsResponseTest {

	private final ObjectMapper objectMapper = new ObjectMapper();

	private JsonNode toJson(ResponseResult<?> result) throws Exception {
		return objectMapper.readTree(DaraclUtils.objectToJsonString(result));
	}

	@Test
	void 기본_응답은_status_200_SUCCESS_이다() throws Exception {
		JsonNode json = toJson(ResponseResult.ok());

		assertEquals(200, json.at("/header/status").asInt());
		// CodeEnumValue 는 @JsonValue(getCode) 라서 숫자로 내려간다(기존 JSP 화면과 같은 값)
		assertTrue(json.at("/header/resultCode").isNumber());
		assertEquals(ResultStatusCode.SUCCESS.getCode(), json.at("/header/resultCode").asInt());
	}

	@Test
	void item_응답은_body_item_에_담긴다() throws Exception {
		JsonNode json = toJson(VarsqlUtils.getResponseResultItemOne("value"));

		assertEquals("value", json.at("/body/item").asText());
		assertEquals(ResultStatusCode.SUCCESS.getCode(), json.at("/header/resultCode").asInt());
	}

	@Test
	void 페이지_응답은_body_list_와_pagination_을_가진다() throws Exception {
		// daracl SearchParameter 는 요청 파라미터(page, pageSize)로만 만든다
		MockHttpServletRequest request = new MockHttpServletRequest();
		request.setParameter("page", "2");
		request.setParameter("pageSize", "10");
		SearchParameter searchParameter = HttpUtils.getSearchParameter(request);
		assertEquals(2, searchParameter.getPage());
		assertEquals(10, searchParameter.getPageSize());

		PageImpl<String> page = new PageImpl<>(List.of("a", "b"), PageRequest.of(1, 10), 12);
		ResponseResult<ListResponse<String>> result = VarsqlUtils.getResponseResult(page, searchParameter);
		JsonNode json = toJson(result);

		assertEquals(2, json.at("/body/list").size());
		assertEquals(12, json.at("/body/pagination/totalCount").asLong());
		assertEquals(2, json.at("/body/pagination/page").asLong());
		assertEquals(10, json.at("/body/pagination/pageSize").asLong());
	}

	@Test
	void 실패_응답은_header_에_코드와_메시지를_담고_status_는_200_이다() throws Exception {
		ResponseResult<ItemResponse<Integer>> result = VarsqlUtils.failResult(VarsqlAppCode.EC_SQL, "msg.code", "error message", ItemResponse.of(1));
		JsonNode json = toJson(result);

		assertEquals(200, json.at("/header/status").asInt());
		assertEquals(VarsqlAppCode.EC_SQL.getCode(), json.at("/header/resultCode").asInt());
		assertEquals("msg.code", json.at("/header/messageCode").asText());
		assertEquals("error message", json.at("/header/resultMessage").asText());
		assertEquals(1, json.at("/body/item").asInt());
	}

	@Test
	void metadata_는_body_metadata_로_내려간다() throws Exception {
		JsonNode json = toJson(ResponseResult.list(List.of("menu"), null, Map.of("schemaInfo", List.of("public"))));

		assertEquals("public", json.at("/body/metadata/schemaInfo/0").asText());
		assertFalse(json.at("/body/list").isMissingNode());
	}

	@Test
	void 검증_실패는_DATA_NOT_VALID_와_필드명을_내려준다() throws Exception {
		BeanPropertyBindingResult bindingResult = new BeanPropertyBindingResult(new Object(), "target");
		bindingResult.addError(new FieldError("target", "uid", "", false, new String[] {"NotBlank"}, null, "valid.required"));

		JsonNode json = toJson(VarsqlUtils.getResponseResultValidItem(bindingResult));

		assertEquals(ResultStatusCode.DATA_NOT_VALID.getCode(), json.at("/header/resultCode").asInt());
		assertEquals("valid.required", json.at("/header/messageCode").asText());
		assertEquals("uid", json.at("/body/item").asText());
	}
}
