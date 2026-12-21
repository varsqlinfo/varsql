package com.varsql.web.common.interceptor;

import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.servlet.HandlerInterceptor;

import com.daracl.common.utils.StringUtils;
import com.varsql.web.app.manager.service.ManagerDbAccessService;
import com.varsql.web.util.SecurityUtil;

/**
 * 매니저 API(/api/manager/**)가 다루는 DB 가 그 매니저가 관리하는 DB 인지 확인한다. 확인은 ManagerDbAccessService 가 한다.
 *
 * <ul>
 *   <li>DB 파라미터 : vconnid, sourceVconnid, targetVconnid(같은 이름 여러 번도 모두), DB 그룹 - DB 연결 변경의 selectItem(쉼표 구분 vconnid).
 *       작업 실행 스케줄 저장(/api/manager/task-jobs)의 vconnid 는 DB 가 아니라("task") 보지 않고, 대신 jobData 에 묶인 작업을 확인한다.</li>
 *   <li>작업 : 경로의 taskId(/api/manager/tasks/{sql|data-migration}/{taskId}/**), 수정 저장의 taskId 파라미터. 작업의 DB 가 모두 관리 DB 여야 한다.</li>
 *   <li>스케줄 : 경로의 jobUid(/api/manager/jobs/{jobUid}/**), 수정 저장의 jobUid 파라미터(작업 실행 / 데이터 백업 / DDL 백업).</li>
 *   <li>관리자는 검사하지 않는다. 게시판은 컨트롤러가 경로의 boardCode 를 확인한다.</li>
 * </ul>
 */
public class ManagerDbAuthInterceptor implements HandlerInterceptor {

	/** 값이 하나의 vconnid 인 파라미터 */
	static final List<String> VCONNID_PARAMS = List.of("vconnid", "sourceVconnid", "targetVconnid");

	/** selectItem 이 vconnid 목록인 경로(DB 그룹 - DB 연결 변경) */
	static final String GROUP_DB_MAPPING_PATTERN = "/api/manager/db-groups/*/databases";

	/** 작업 실행 스케줄 저장. vconnid 파라미터는 DB 가 아니다 */
	static final String TASK_JOB_SAVE_PATH = "/api/manager/task-jobs";

	/** 경로에 작업 id 가 있는 API */
	static final List<String> TASK_PATH_PATTERNS = List.of(
			"/api/manager/tasks/sql/{taskId}", "/api/manager/tasks/sql/{taskId}/**",
			"/api/manager/tasks/data-migration/{taskId}", "/api/manager/tasks/data-migration/{taskId}/**");

	/** 작업 저장(taskId 가 있으면 수정) */
	static final List<String> TASK_SAVE_PATHS = List.of("/api/manager/tasks/sql", "/api/manager/tasks/data-migration");

	/** 경로에 스케줄 id 가 있는 API */
	static final List<String> JOB_PATH_PATTERNS = List.of("/api/manager/jobs/{jobUid}", "/api/manager/jobs/{jobUid}/**");

	/** 스케줄 저장(jobUid 가 있으면 수정) */
	static final List<String> JOB_SAVE_PATHS = List.of(TASK_JOB_SAVE_PATH, "/api/manager/data-backups", "/api/manager/ddl-backups");

	/** 작업 / 스케줄 id 가 아닌 하위 경로 */
	static final List<String> NOT_ID_SEGMENTS = List.of("options", "cron-preview");

	private static final AntPathMatcher PATH_MATCHER = new AntPathMatcher();

	private final ObjectProvider<ManagerDbAccessService> managerDbAccessServiceProvider;

	public ManagerDbAuthInterceptor(ObjectProvider<ManagerDbAccessService> managerDbAccessServiceProvider) {
		this.managerDbAccessServiceProvider = managerDbAccessServiceProvider;
	}

	@Override
	public boolean preHandle(HttpServletRequest req, HttpServletResponse res, Object handler) {
		if (SecurityUtil.isAdmin()) {
			return true;
		}

		String path = pathWithinApplication(req);
		List<String> vconnids = requestedVconnids(req, path);
		List<String> taskIds = requestedTaskIds(req, path);
		List<String> jobUids = requestedJobUids(req, path);
		boolean taskJobSave = isPost(req) && TASK_JOB_SAVE_PATH.equals(path);

		if (vconnids.isEmpty() && taskIds.isEmpty() && jobUids.isEmpty() && !taskJobSave) {
			return true;
		}

		ManagerDbAccessService accessService = managerDbAccessServiceProvider.getObject();
		accessService.checkVconnids(vconnids, path);
		for (String taskId : taskIds) {
			accessService.checkTask(taskId);
		}
		for (String jobUid : jobUids) {
			accessService.checkJob(jobUid);
		}
		if (taskJobSave) {
			// 새로 묶는 작업도 관리 DB 의 작업이어야 한다
			accessService.checkTaskJobData(req.getParameter("jobData"));
		}
		return true;
	}

	/** 요청이 가리키는 vconnid 목록(빈 값은 뺀다) */
	static List<String> requestedVconnids(HttpServletRequest req, String path) {
		List<String> result = new ArrayList<>();

		if (!TASK_JOB_SAVE_PATH.equals(path)) {
			for (String name : VCONNID_PARAMS) {
				addAll(result, req.getParameterValues(name));
			}
		}

		if (PATH_MATCHER.match(GROUP_DB_MAPPING_PATTERN, path)) {
			String selectItem = req.getParameter("selectItem");
			if (selectItem != null) {
				addAll(result, selectItem.split(","));
			}
		}
		return result;
	}

	/** 경로의 taskId, 작업 수정 저장의 taskId */
	static List<String> requestedTaskIds(HttpServletRequest req, String path) {
		List<String> result = new ArrayList<>();
		addIfPresent(result, pathVariable(TASK_PATH_PATTERNS, path, "taskId"));
		if (isPost(req) && TASK_SAVE_PATHS.contains(path)) {
			addAll(result, req.getParameterValues("taskId"));
		}
		return result;
	}

	/** 경로의 jobUid, 스케줄 수정 저장의 jobUid */
	static List<String> requestedJobUids(HttpServletRequest req, String path) {
		List<String> result = new ArrayList<>();
		addIfPresent(result, pathVariable(JOB_PATH_PATTERNS, path, "jobUid"));
		if (isPost(req) && JOB_SAVE_PATHS.contains(path)) {
			addAll(result, req.getParameterValues("jobUid"));
		}
		return result;
	}

	private static String pathVariable(List<String> patterns, String path, String name) {
		for (String pattern : patterns) {
			if (PATH_MATCHER.match(pattern, path)) {
				String value = PATH_MATCHER.extractUriTemplateVariables(pattern, path).get(name);
				if (value != null && !NOT_ID_SEGMENTS.contains(value)) {
					return value;
				}
			}
		}
		return null;
	}

	private static boolean isPost(HttpServletRequest req) {
		return "POST".equalsIgnoreCase(req.getMethod());
	}

	private static void addAll(List<String> result, String[] values) {
		if (values == null) {
			return;
		}
		for (String value : values) {
			addIfPresent(result, value);
		}
	}

	private static void addIfPresent(List<String> result, String value) {
		if (!StringUtils.isBlank(value)) {
			result.add(value.trim());
		}
	}

	/** 컨텍스트 경로를 뺀 요청 경로 */
	private static String pathWithinApplication(HttpServletRequest req) {
		String uri = req.getRequestURI();
		String contextPath = req.getContextPath();
		return contextPath != null && uri.startsWith(contextPath) ? uri.substring(contextPath.length()) : uri;
	}
}
