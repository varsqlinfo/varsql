package com.varsql.web.app.manager.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.manager.service.SchedulerMgmtServiceImpl;
import com.varsql.web.scheduler.CronPreviewUtils;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 스케줄 작업 공통(상세, 삭제, 실행 제어, 이력) REST API (매니저).
 *
 * 2026. 12. 19. varsql REST 전환(/api/manager/jobs).
 */
@RestController
@RequestMapping("/api/manager/jobs")
@RequiredArgsConstructor
public class SchedulerMgmtController {

	private final SchedulerMgmtServiceImpl schedulerMgmtServiceImpl;

	/** cron 식 검사와 다음 실행 시각(Quartz). 파라미터: expression, timezone, count */
	@GetMapping("/cron-preview")
	public ResponseResult<?> cronPreview(@RequestParam(value = "expression", required = true) String expression
			, @RequestParam(value = "timezone", required = false) String timezone
			, @RequestParam(value = "count", defaultValue = "10") int count) {
		return VarsqlUtils.getResponseResultItemOne(CronPreviewUtils.preview(expression, timezone, count, new java.util.Date()));
	}

	@GetMapping("/{jobUid}")
	public ResponseResult<?> detail(@PathVariable("jobUid") String jobUid) {
		return schedulerMgmtServiceImpl.findDetailInfo(jobUid);
	}

	@DeleteMapping("/{jobUid}")
	public ResponseResult<?> delete(@PathVariable("jobUid") String jobUid) {
		return schedulerMgmtServiceImpl.delete(jobUid);
	}

	/** 실행 제어. 파라미터: mode(run, pause, resume ...) */
	@PostMapping("/{jobUid}/control")
	public ResponseResult<?> jobCtrl(@PathVariable("jobUid") String jobUid, @RequestParam(value = "mode", required = true) String mode) {
		return schedulerMgmtServiceImpl.jobCtrl(jobUid, mode);
	}

	/** 실행 이력. 파라미터: page, pageSize */
	@GetMapping("/{jobUid}/history")
	public ResponseResult<?> history(@PathVariable("jobUid") String jobUid, HttpServletRequest req){
		return schedulerMgmtServiceImpl.findHistory(jobUid, HttpUtils.getSearchParameter(req));
	}
}
