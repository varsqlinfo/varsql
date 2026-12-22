package com.varsql.web.app.admin.controller;

import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.constants.ResultStatusCode;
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
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.admin.service.AdminDbMgmtServiceImpl;
import com.varsql.web.dto.db.DBConnectionRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * DB 접속 정보 관리 REST API (관리자).
 *
 * 2026. 12. 19. varsql REST 전환(/api/admin/databases).
 */
@RestController
@RequestMapping("/api/admin/databases")
@RequiredArgsConstructor
public class AdminDbMgmtController {

	private final AdminDbMgmtServiceImpl adminServiceImpl;

	@GetMapping
	public ResponseResult<?> dblist(HttpServletRequest req) throws Exception {
		return adminServiceImpl.selectDblist(HttpUtils.getSearchParameter(req));
	}

	/** 접속 이름 검색(중복 확인 등) */
	@GetMapping("/names")
	public ResponseResult<?> dbNameSearch(HttpServletRequest req) throws Exception {
		return adminServiceImpl.selectDbNameSearch(HttpUtils.getSearchParameter(req));
	}

	/** DB 유형별 드라이버 목록. 파라미터: dbtype */
	@GetMapping("/drivers")
	public ResponseResult<?> dbDriver(@RequestParam(value = "dbtype", required = true) String dbtype) throws Exception {
		return adminServiceImpl.selectDbDriverList(dbtype);
	}

	/** jdbc 드라이버 제공자 목록 */
	@GetMapping("/jdbc-providers")
	public ResponseResult<?> jdbcProviderList(HttpServletRequest req) throws Exception {
		return adminServiceImpl.jdbcProviderList(HttpUtils.getSearchParameter(req));
	}

	/** 접속 확인(저장 전 입력 값으로) */
	@PostMapping("/connection-check")
	public ResponseResult<?> dbConnectionCheck(@Valid DBConnectionRequestDTO vtConnection, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return adminServiceImpl.connectionCheck(vtConnection);
	}

	/** 등록 */
	@PostMapping
	public ResponseResult<?> dbSave(@Valid DBConnectionRequestDTO vtConnection, BindingResult result) throws Exception {
		if(result.hasErrors()){
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		// 비밀번호 확인(화면에서만 검사하던 것)
		String vpw = vtConnection.getVpw() == null ? "" : vtConnection.getVpw();
		String confirmPw = vtConnection.getConfirmPw() == null ? "" : vtConnection.getConfirmPw();
		if(!vpw.equals(confirmPw)){
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.password.identical", null, ItemResponse.of("confirmPw"));
		}
		return adminServiceImpl.saveVtconnectionInfo(vtConnection);
	}

	/** 수정. vconnid 는 경로 값이 DTO 로 바인딩된다 */
	@PutMapping("/{vconnid}")
	public ResponseResult<?> dbUpdate(@Valid DBConnectionRequestDTO vtConnection, BindingResult result) throws Exception {
		return dbSave(vtConnection, result);
	}

	@GetMapping("/{vconnid}")
	public ResponseResult<?> dbDetail(@PathVariable("vconnid") String vconnid) throws Exception {
		return adminServiceImpl.selectDetailObject(vconnid);
	}

	@DeleteMapping("/{vconnid}")
	public ResponseResult<?> dbDelete(@PathVariable("vconnid") String vconnid) throws Exception {
		return VarsqlUtils.getResponseResultItemOne(adminServiceImpl.deleteVtconnectionInfo(vconnid));
	}

	/** 커넥션 풀 닫기 */
	@PostMapping("/{vconnid}/connection-close")
	public ResponseResult<?> dbConnectionClose(@PathVariable("vconnid") String vconnid) throws Exception {
		return adminServiceImpl.connectionClose(vconnid);
	}

	/** 커넥션 풀 다시 만들기 */
	@PostMapping("/{vconnid}/connection-reset")
	public ResponseResult<?> dbConnectionReset(@PathVariable("vconnid") String vconnid) throws Exception {
		return adminServiceImpl.dbConnectionReset(vconnid);
	}

	/** 접속 정보 복사 */
	@PostMapping("/{vconnid}/copy")
	public ResponseResult<?> dbConnectionCopy(@PathVariable("vconnid") String vconnid) throws Exception {
		return adminServiceImpl.dbConnectionCopy(vconnid);
	}

	/** 접속 비밀번호 보기. 관리자 비밀번호(userPw)를 다시 확인한다. 비밀번호가 URL 에 남지 않도록 POST */
	@PostMapping("/{vconnid}/password-view")
	public ResponseResult<?> dbPwView(@PathVariable("vconnid") String vconnid
			,@RequestParam(value = "userPw", required = true) String userPw) throws Exception {
		return adminServiceImpl.viewVtConntionPwInfo(vconnid, userPw);
	}
}
