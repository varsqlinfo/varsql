package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.DbGroupServiceImpl;
import com.varsql.web.dto.db.DBGroupRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * DB 그룹 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/db-groups). 화면은 React 로 대체한다.
 */
@RestController
@RequestMapping("/api/manager/db-groups")
@RequiredArgsConstructor
public class DbGroupController {

	private final DbGroupServiceImpl dbGroupServiceImpl;

	/** 그룹 목록. 검색 파라미터: searchValue, page, pageSize */
	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return dbGroupServiceImpl.selectDbGroupList(HttpUtils.getSearchParameter(req));
	}

	/** 그룹 등록. 파라미터: groupName, groupDesc */
	@PostMapping
	public ResponseResult<?> save(@Valid DBGroupRequestDTO dbGroupInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return dbGroupServiceImpl.saveDbGroupInfo(dbGroupInfo);
	}

	/** 그룹 수정. groupId 는 경로 값이 DTO 로 바인딩된다 */
	@PutMapping("/{groupId}")
	public ResponseResult<?> update(@Valid DBGroupRequestDTO dbGroupInfo, BindingResult result) throws Exception {
		return save(dbGroupInfo, result);
	}

	@DeleteMapping("/{groupId}")
	public ResponseResult<?> delete(@PathVariable("groupId") String groupId) throws Exception {
		return dbGroupServiceImpl.deleteDbGroupInfo(groupId);
	}

	/** 그룹에 연결된 DB 목록 */
	@GetMapping("/{groupId}/databases")
	public ResponseResult<?> dbGroupMappingList(@PathVariable("groupId") String groupId, HttpServletRequest req) throws Exception {
		return dbGroupServiceImpl.groupNDbMappingList(groupId, HttpUtils.getSearchParameter(req));
	}

	/** 그룹 - DB 연결 변경. 파라미터: selectItem(쉼표 구분 vconnid), mode(add, del). 성공하면 변경된 목록을 내려준다 */
	@PutMapping("/{groupId}/databases")
	public ResponseResult<?> groupDbMapping(@PathVariable("groupId") String groupId
			,@RequestParam(value = "selectItem", required = true)  String selectItem
			,@RequestParam(value = "mode", required = true , defaultValue = "del") String mode
			, HttpServletRequest req) throws Exception {
		ResponseResult<ItemResponse<Boolean>> result = dbGroupServiceImpl.updateGroupNDbMappingInfo(selectItem ,groupId ,mode);
		if(!Boolean.TRUE.equals(result.getBody().getItem())) return result;
		return dbGroupServiceImpl.groupNDbMappingList(groupId, HttpUtils.getSearchParameter(req));
	}

	/** 그룹에 연결된 사용자 목록 */
	@GetMapping("/{groupId}/users")
	public ResponseResult<?> dbGroupUserMappingList(@PathVariable("groupId") String groupId, HttpServletRequest req) throws Exception {
		return dbGroupServiceImpl.groupNUserMappingList(groupId, HttpUtils.getSearchParameter(req));
	}

	/** 그룹 - 사용자 연결 변경. 파라미터: selectItem(쉼표 구분 viewid), mode(add, del) */
	@PutMapping("/{groupId}/users")
	public ResponseResult<?> dbGroupUserMapping(@PathVariable("groupId") String groupId
			,@RequestParam(value = "selectItem", required = true)  String selectItem
			,@RequestParam(value = "mode", required = true , defaultValue = "del") String mode
			,HttpServletRequest req) {
		ResponseResult<ItemResponse<Boolean>> result = dbGroupServiceImpl.updateGroupNUserMappingInfo(selectItem, groupId, mode);
		if(!Boolean.TRUE.equals(result.getBody().getItem())) return result;
		return dbGroupServiceImpl.groupNUserMappingList(groupId, HttpUtils.getSearchParameter(req));
	}
}
