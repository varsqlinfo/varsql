package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.UserMgmtServiceImpl;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 사용자 관리 REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/users).
 */
@RestController
@RequestMapping("/api/manager/users")
@RequiredArgsConstructor
public class UserMgmtController {

	private final UserMgmtServiceImpl userMgmtServiceImpl;

	@GetMapping
	public ResponseResult<?> userList(HttpServletRequest req) throws Exception {
		return userMgmtServiceImpl.selectUserList(HttpUtils.getSearchParameter(req));
	}

	/** 접근 승인 변경. 파라미터: acceptyn(Y, N), selectItem(쉼표 구분 viewid) */
	@PutMapping("/accept")
	public ResponseResult<?> updAcceptYn(@RequestParam(value = "acceptyn", required = true) String acceptyn
			,@RequestParam(value = "selectItem", required = true) String selectItem) throws Exception {
		return userMgmtServiceImpl.updateAccept(acceptyn ,selectItem);
	}

	/** 사용자 상세(body.item 사용자, body.metadata.dbConnList, dbGroup) */
	@GetMapping("/{viewid}")
	public ResponseResult<?> userDetail(@PathVariable("viewid") String viewid) throws Exception {
		return userMgmtServiceImpl.userDetail(viewid);
	}

	/** 사용자 차단 변경. 파라미터: blockYn */
	@PutMapping("/{viewid}/block")
	public ResponseResult<?> blockYn(@PathVariable("viewid") String viewid
			,@RequestParam(value = "blockYn", required = true) String blockYn) throws Exception {
		return userMgmtServiceImpl.updateBlockYn(viewid, blockYn);
	}

	/** 비밀번호 초기화 */
	@PostMapping("/{viewid}/password-reset")
	public ResponseResult<?> initPassword(@PathVariable("viewid") String viewid) throws Exception {
		return userMgmtServiceImpl.initPassword(viewid);
	}

	/** 사용자의 DB 차단 변경. 파라미터: vconnid, mode */
	@PutMapping("/{viewid}/db-block")
	public ResponseResult<?> userDbBlock(@PathVariable("viewid") String viewid
			,@RequestParam(value = "vconnid", required = true) String vconnid
			,@RequestParam(value = "mode", required = true) String mode
			, HttpServletRequest req) throws Exception {
		return userMgmtServiceImpl.userDbBlock(viewid, vconnid, VarsqlUtils.getIncludeDefaultParam(req));
	}

	/** 사용자를 DB 그룹에서 제외 */
	@DeleteMapping("/{viewid}/db-groups/{groupId}")
	public ResponseResult<?> removeDbGroup(@PathVariable("viewid") String viewid, @PathVariable("groupId") String groupId) throws Exception {
		return userMgmtServiceImpl.removeDbGroup(groupId, viewid);
	}
}
