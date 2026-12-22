package com.varsql.web.app.user.controller;

import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.crypto.EncryptDecryptException;
import com.varsql.web.app.user.service.JoinServiceImpl;
import com.varsql.web.dto.user.UserReqeustDTO;
import com.varsql.web.util.VarsqlUtils;

/**
 * 회원 가입 REST API (로그인 전).
 *
 * 2026. 12. 19. varsql REST 전환(/api/join). 가입 화면은 React 로 대체한다.
 */
@RestController
@RequestMapping("/api/join")
public class JoinController {

	private final JoinServiceImpl joinServiceImpl;

	public JoinController(JoinServiceImpl joinServiceImpl) {
		this.joinServiceImpl = joinServiceImpl;
	}

	/** 가입. 파라미터: uid, uname, uemail, upw, confirmUpw ... body.item: 저장 여부 */
	@PostMapping
	public ResponseResult<?> insertUserInfo(@Valid UserReqeustDTO joinForm, BindingResult result) throws EncryptDecryptException {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}

		// 비밀번호 확인(기존 화면은 브라우저에서만 검사했다)
		if(!joinForm.getUpw().equals(joinForm.getConfirmUpw())){
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.password.identical", null, ItemResponse.of("confirmUpw"));
		}

		Long idCheck = joinServiceImpl.idCheck(joinForm.getUid()).getBody().getItem();

		if(idCheck > 0){
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, null, ItemResponse.of("uid"));
		}

		// 이메일 중복(화면의 사전 확인에만 맡기지 않는다)
		if(joinServiceImpl.emailCount(joinForm.getUemail()) > 0){
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, null, ItemResponse.of("uemail"));
		}

		return ResponseResult.item(joinServiceImpl.saveUser(joinForm));
	}

	/** 아이디 중복 확인. body.item: 같은 아이디 수 */
	@GetMapping("/id-check")
	public ResponseResult<?> idCheck(@RequestParam(value = "uid", required = true) String uid) {
		return joinServiceImpl.idCheck(uid);
	}

	/** 이메일 중복 확인 */
	@GetMapping("/email-check")
	public ResponseResult<?> emailCheck(@RequestParam(value = "uemail", required = true) String uemail) {
		return joinServiceImpl.emailCheck(uemail);
	}
}
