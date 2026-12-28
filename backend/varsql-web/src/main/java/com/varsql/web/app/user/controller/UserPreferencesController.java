package com.varsql.web.app.user.controller;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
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
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.web.app.user.service.UserPreferencesServiceImpl;
import com.varsql.web.common.service.UserCommonService;
import com.varsql.web.dto.user.PasswordRequestDTO;
import com.varsql.web.dto.user.QnARequesetDTO;
import com.varsql.web.dto.user.UserModReqeustDTO;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 사용자 환경설정(내 정보, 비밀번호, 문의) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/user/...). 화면(JSP)은 React 로 대체한다.
 */
@RestController
@RequestMapping("/api/user")
@RequiredArgsConstructor
public class UserPreferencesController {

	private final UserPreferencesServiceImpl userPreferencesServiceImpl;

	private final UserCommonService userCommonService;

	/**
	 * 내 정보(기존 환경설정 메인 화면의 detailInfo).
	 * 엔티티에는 지연 로딩 연관과 비밀번호가 있어 화면에서 쓰는 값만 내려준다.
	 */
	@GetMapping("/profile")
	public ResponseResult<?> profile(HttpServletRequest req) throws Exception {
		UserEntity user = userPreferencesServiceImpl.findUserInfo(SecurityUtil.userViewId(req));

		Map<String, Object> item = new LinkedHashMap<>();
		item.put("uid", user.getUid());
		item.put("uname", user.getUname());
		item.put("uemail", user.getUemail());
		item.put("orgNm", user.getOrgNm());
		item.put("deptNm", user.getDeptNm());
		item.put("mobileNo", user.getMobileNo());
		item.put("telNo", user.getTelNo());
		item.put("empNo", user.getEmpNo());
		item.put("lang", user.getLang());
		item.put("description", user.getDescription());
		return ResponseResult.item(item);
	}

	/** 내 정보 수정. 파라미터: uname, uemail(선택), orgNm, deptNm, mobileNo, telNo, empNo, lang, description */
	@PutMapping("/profile")
	public ResponseResult<?> userInfoSave(@Valid UserModReqeustDTO userForm, BindingResult result, HttpServletRequest req, HttpServletResponse res) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		// 이메일을 보냈으면 비어 있지 않아야 하고 다른 사용자와 겹치지 않아야 한다
		if(userForm.getUemail() != null) {
			String email = userForm.getUemail().trim();
			if(email.isEmpty()) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, null, ItemResponse.of("uemail"));
			}
			if(userPreferencesServiceImpl.otherUserEmailCount(email) > 0) {
				return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, null, ItemResponse.of("uemail"));
			}
			userForm.setUemail(email);
		}
		return VarsqlUtils.getResponseResultItemOne(userPreferencesServiceImpl.updateUserInfo(userForm, req, res));
	}

	/** 내 정보의 이메일 중복 확인. body.item: 같은 이메일을 쓰는 다른 사용자 수(내 이메일은 세지 않는다) */
	@GetMapping("/profile/email-check")
	public ResponseResult<?> profileEmailCheck(@RequestParam(value = "uemail", required = true) String uemail) {
		return VarsqlUtils.getResponseResultItemOne(userPreferencesServiceImpl.otherUserEmailCount(uemail.trim()));
	}

	/** 비밀번호 변경. 파라미터: currPw, upw, confirmUpw (PasswordRequestDTO) */
	@PutMapping("/password")
	public ResponseResult<?> passwordSave(@Valid PasswordRequestDTO passwordForm, BindingResult result, HttpServletRequest req) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}

		// 새 비밀번호 확인 값 검사(가입 화면과 같은 응답)
		if(!passwordForm.getUpw().equals(passwordForm.getConfirmUpw())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.password.identical", null, ItemResponse.of("confirmUpw"));
		}

		passwordForm.setViewid(SecurityUtil.userViewId(req));
		return userPreferencesServiceImpl.updatePasswordInfo(passwordForm);
	}

	/**
	 * 환경설정 화면(저장 sql, 가져오기 / 내보내기 파일)에서 쓰는 DB 목록(기존 화면의 dblist).
	 * 해당 API 들이 vconnid 를 받으므로 vconnid 를 같이 준다.
	 */
	@GetMapping("/preferences/databases")
	public ResponseResult<?> databases() throws Exception {
		List<Map<String, Object>> list = new ArrayList<>();
		for (DatabaseInfo info : userCommonService.databaseList()) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("vconnid", info.getVconnid());
			item.put("type", info.getType());
			item.put("name", info.getName());
			list.add(item);
		}
		return ResponseResult.list(list);
	}

	/** 내 문의 목록. 검색 파라미터: searchValue, page, pageSize */
	@GetMapping("/qna")
	public ResponseResult<?> qnalist(HttpServletRequest req) throws Exception {
		return userPreferencesServiceImpl.searchQna(HttpUtils.getSearchParameter(req));
	}

	/** 문의 등록. 파라미터: title, question */
	@PostMapping("/qna")
	public ResponseResult<?> insQna(@Valid QnARequesetDTO qnaInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		qnaInfo.setQnaid(null);
		return userPreferencesServiceImpl.saveQnaInfo(qnaInfo, true);
	}

	/** 문의 수정(본인 글만). 파라미터: title, question */
	@PutMapping("/qna/{qnaid}")
	public ResponseResult<?> qnaUpdate(@PathVariable("qnaid") String qnaid, @Valid QnARequesetDTO qnaInfo, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		qnaInfo.setQnaid(qnaid);
		return userPreferencesServiceImpl.saveQnaInfo(qnaInfo, false);
	}

	/** 문의 삭제(본인 글, 답변 전만) */
	@DeleteMapping("/qna/{qnaid}")
	public ResponseResult<?> qnaDelete(@PathVariable("qnaid") String qnaid) throws Exception {
		return userPreferencesServiceImpl.deleteQnaInfo(qnaid);
	}
}
