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
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.UserMgmtServiceImpl;
import com.varsql.web.app.manager.service.UserOtpMgmtServiceImpl;
import com.varsql.web.dto.user.UserInfoMgmtRequestDTO;
import com.varsql.web.dto.user.UserReqeustDTO;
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

	private final UserOtpMgmtServiceImpl userOtpMgmtServiceImpl;

	@GetMapping
	public ResponseResult<?> userList(HttpServletRequest req) throws Exception {
		return userMgmtServiceImpl.selectUserList(HttpUtils.getSearchParameter(req));
	}

	/**
	 * 사용자 등록. 파라미터: uid, uname, uemail, upw, confirmUpw, orgNm, deptNm, description (가입과 같은 규칙).
	 * 가입과 달리 승인된 USER 로 만든다. 아이디 · 메일이 겹치면 DUPLICATES(body.item = uid / uemail)
	 */
	@PostMapping
	public ResponseResult<?> createUser(@Valid UserReqeustDTO userForm, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		if(!userForm.getUpw().equals(userForm.getConfirmUpw())){
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.password.identical", null, ItemResponse.of("confirmUpw"));
		}
		return userMgmtServiceImpl.createUser(userForm);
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

	/**
	 * 사용자 정보 수정. 파라미터: uname, uemail, orgNm, deptNm, description.
	 * 자기보다 권한이 낮은 사용자만 고칠 수 있다. 메일이 다른 사용자와 겹치면 DUPLICATES(body.item = uemail)
	 */
	@PutMapping("/{viewid}")
	public ResponseResult<?> updateUserInfo(@PathVariable("viewid") String viewid, @Valid UserInfoMgmtRequestDTO userForm, BindingResult result) {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return userMgmtServiceImpl.updateUserInfo(viewid, userForm);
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

	/** 로그인 추가 인증(OTP) 상태 : 전역 설정, 필수 여부, 허용 수단, 인증 앱 등록 여부, 남은 복구 코드 수 */
	@GetMapping("/{viewid}/otp")
	public ResponseResult<?> otpDetail(@PathVariable("viewid") String viewid) {
		return userOtpMgmtServiceImpl.detail(viewid);
	}

	/** OTP 정책 변경. 파라미터: required, totpAllowed, emailAllowed (Y, N) */
	@PutMapping("/{viewid}/otp")
	public ResponseResult<?> otpPolicy(@PathVariable("viewid") String viewid
			,@RequestParam(value = "required", required = true) String required
			,@RequestParam(value = "totpAllowed", required = true) String totpAllowed
			,@RequestParam(value = "emailAllowed", required = true) String emailAllowed) {
		return userOtpMgmtServiceImpl.savePolicy(viewid, "Y".equals(required), "Y".equals(totpAllowed), "Y".equals(emailAllowed));
	}

	/** OTP 초기화 : 등록한 인증 앱과 복구 코드를 지운다(다음 로그인에서 다시 등록) */
	@PostMapping("/{viewid}/otp/reset")
	public ResponseResult<?> otpReset(@PathVariable("viewid") String viewid) {
		return userOtpMgmtServiceImpl.reset(viewid);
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
