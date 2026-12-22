package com.varsql.web.app.manager.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.util.VarsqlDateUtils;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.web.app.database.service.SQLServiceImpl;
import com.varsql.web.app.manager.service.SqlStatsServiceImpl;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * sql 통계 / 이력 / 실행 중 sql REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/stats). DB 목록은 /api/manager/common/database-options.
 */
@RestController
@RequestMapping("/api/manager/stats")
@RequiredArgsConstructor
public class SqlStatsController {

	private final SqlStatsServiceImpl sqlStatsServiceImpl;

	private final SQLServiceImpl sqlServiceImpl;

	/** 통계 화면 기본 검색 기간(기존 화면 모델의 startDate, currentDate) */
	@GetMapping("/default-period")
	public ResponseResult<?> defaultPeriod() throws Exception {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("startDate", VarsqlDateUtils.calcDateFormat(-7, VarsqlDateUtils.DateCheckType.DAY, VarsqlConstants.DATE_FORMAT));
		item.put("currentDate", VarsqlDateUtils.currentDateFormat());
		return ResponseResult.item(item);
	}

	/** 기간별 sql 통계. 파라미터: vconnid, s_date, e_date */
	@GetMapping("/date")
	public ResponseResult<?> dbSqlDateStats(@RequestParam(value = HttpParamConstants.VCONNID, required = true) String vconnid
			,@RequestParam(value = HttpParamConstants.SEARCH_START_DATE, required = true, defaultValue = "") String s_date
			,@RequestParam(value = HttpParamConstants.SEARCH_END_DATE, required = true, defaultValue = "") String e_date) throws Exception {
		if(!validDates(s_date, e_date)) return invalidDate();
		return sqlStatsServiceImpl.dbSqlDateStats(vconnid, s_date, e_date);
	}

	/** 일별 sql 통계. 파라미터: vconnid, s_date, e_date */
	@GetMapping("/day")
	public ResponseResult<?> dbSqlDayStats(@RequestParam(value = HttpParamConstants.VCONNID, required = true) String vconnid
			,@RequestParam(value = HttpParamConstants.SEARCH_START_DATE, required = true, defaultValue = "") String s_date
			,@RequestParam(value = HttpParamConstants.SEARCH_END_DATE, required = true, defaultValue = "") String e_date) throws Exception {
		if(!validDates(s_date, e_date)) return invalidDate();
		return sqlStatsServiceImpl.dbSqlDayStats(vconnid, s_date, e_date);
	}

	/** 사용자 순위. 파라미터: vconnid, s_date, e_date, command_type */
	@GetMapping("/user-rank")
	public ResponseResult<?> dbSqlDayUserRank(@RequestParam(value = HttpParamConstants.VCONNID, required = true) String vconnid
			,@RequestParam(value = HttpParamConstants.SEARCH_START_DATE, required = true, defaultValue = "") String s_date
			,@RequestParam(value = HttpParamConstants.SEARCH_END_DATE, required = true, defaultValue = "") String e_date
			,@RequestParam(value = "command_type", required = false, defaultValue = "") String command_type) throws Exception {
		if(!validDates(s_date, e_date)) return invalidDate();
		return sqlStatsServiceImpl.dbSqlDayUserRank(vconnid, s_date, e_date ,command_type);
	}

	/** 날짜 파라미터 형식 확인(형식이 틀리면 500 이 아니라 DATA_NOT_VALID) */
	private boolean validDates(String... dates) {
		try {
			for(String date : dates) {
				com.varsql.web.util.ConvertUtils.stringToLocalDateTime(date);
			}
			return true;
		}catch(RuntimeException e) {
			return false;
		}
	}

	private ResponseResult<?> invalidDate() {
		return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid date format", com.daracl.common.app.beans.api.ItemResponse.of("s_date"));
	}

	/** sql 실행 이력. 파라미터: vconnid, page, pageSize, searchValue ... */
	@GetMapping("/logs")
	public ResponseResult<?> findSqlLog(@RequestParam(value = HttpParamConstants.VCONNID, required = true) String vconnid, HttpServletRequest req) throws Exception {
		return sqlStatsServiceImpl.findSqlLog(vconnid, HttpUtils.getSearchParameter(req));
	}

	/** 실행 중인 sql 목록 */
	@GetMapping("/executing")
	public ResponseResult<?> allExecuteStatements() throws Exception {
		return ResponseResult.list(SqlExecuteManager.getInstance().allExecuteStatements());
	}

	/** 실행 중인 sql 취소. 파라미터: requid$$ */
	@PostMapping("/executing/cancel")
	public ResponseResult<?> requestCancel(@RequestParam(value = HttpParamConstants.REQ_UID, required = true) String requestUid) throws Exception {
		return VarsqlUtils.getResponseResultItemOne(sqlServiceImpl.requestCancel(requestUid));
	}
}
