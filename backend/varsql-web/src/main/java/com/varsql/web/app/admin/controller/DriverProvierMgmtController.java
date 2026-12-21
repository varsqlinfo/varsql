package com.varsql.web.app.admin.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.admin.service.DriverProvierMgmtServiceImpl;
import com.varsql.web.dto.db.DBTypeDriverProviderRequestDTO;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * jdbc 드라이버 제공자 관리 REST API (관리자).
 *
 * 2026. 12. 19. varsql REST 전환(/api/admin/drivers).
 */
@RestController
@RequestMapping("/api/admin/drivers")
@RequiredArgsConstructor
public class DriverProvierMgmtController {

	private final DriverProvierMgmtServiceImpl driverProvierMgmtServiceImpl;

	@GetMapping
	public ResponseResult<?> list(HttpServletRequest req) throws Exception {
		return driverProvierMgmtServiceImpl.list(HttpUtils.getSearchParameter(req));
	}

	@GetMapping("/db-types")
	public ResponseResult<?> dbTypeList() throws Exception {
		return driverProvierMgmtServiceImpl.dbTypeList();
	}

	/** DB 유형별 기본 드라이버 목록. 파라미터: dbtype */
	@GetMapping("/driver-classes")
	public ResponseResult<?> driverList(@RequestParam(value = "dbtype", required = true) String dbtype) throws Exception {
		return driverProvierMgmtServiceImpl.driverList(dbtype);
	}

	@GetMapping("/{driverProviderId}")
	public ResponseResult<?> detail(@PathVariable("driverProviderId") String driverProviderId) throws Exception {
		return driverProvierMgmtServiceImpl.detail(driverProviderId);
	}

	/** 드라이버 로드 확인(저장 전 입력 값으로) */
	@PostMapping("/check")
	public ResponseResult<?> driverCheck(@Valid DBTypeDriverProviderRequestDTO dto, BindingResult result) throws Exception {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return driverProvierMgmtServiceImpl.driverCheck(dto);
	}

	/** 저장(driverProviderId 가 있으면 수정) */
	@PostMapping
	public ResponseResult<?> save(@Valid DBTypeDriverProviderRequestDTO dto, BindingResult result) throws Exception {
		if (result.hasErrors()) {
			return VarsqlUtils.getResponseResultValidItem(result);
		}
		return driverProvierMgmtServiceImpl.saveInfo(dto);
	}

	@DeleteMapping("/{driverProviderId}")
	public ResponseResult<?> delete(@PathVariable("driverProviderId") String driverProviderId) throws Exception {
		return VarsqlUtils.getResponseResultItemOne(driverProvierMgmtServiceImpl.deleteInfo(driverProviderId));
	}
}
