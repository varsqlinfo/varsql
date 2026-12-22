package com.varsql.web.app.manager.service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.utils.DaraclUtils;
import com.daracl.common.utils.StringUtils;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.db.DBConnectionResponseDTO;
import com.varsql.web.dto.scheduler.TaskJobVO;
import com.varsql.web.dto.task.TaskExecutionVO;
import com.varsql.web.exception.VarsqlAccessDeniedException;
import com.varsql.web.model.entity.scheduler.JobEntity;
import com.varsql.web.model.entity.task.TaskEntity;
import com.varsql.web.model.entity.task.TaskSqlEntity;
import com.varsql.web.model.entity.task.TaskTransferEntity;
import com.varsql.web.repository.scheduler.JobEntityRepository;
import com.varsql.web.repository.task.TaskRepository;
import com.varsql.web.util.SecurityUtil;

/**
 * 매니저가 다루는 DB / 작업(task) / 스케줄(job)이 그 매니저가 관리하는 DB 의 것인지 확인한다.
 *
 * <ul>
 *   <li>관리 DB 는 매니저 화면의 DB 목록과 같은 기준(ManagerCommonServiceImpl.selectdbList)이다. 관리자는 모든 DB 를 다룬다.</li>
 *   <li>SQL 작업은 vconnid, 데이터 이관 작업은 source / target vconnid 가 모두 관리 DB 여야 한다.</li>
 *   <li>백업 스케줄은 연결된 DB, 작업 실행 스케줄은 묶인 작업 모두가 관리 DB 의 것이어야 한다.</li>
 *   <li>없는 작업 / 스케줄은 여기서 막지 않는다(서비스가 not found 로 응답한다).</li>
 * </ul>
 */
@Service
@Transactional(readOnly = true, value = ResourceConfigConstants.APP_TRANSMANAGER)
public class ManagerDbAccessService {

	private static final Logger logger = LoggerFactory.getLogger(ManagerDbAccessService.class);

	private final ManagerCommonServiceImpl managerCommonServiceImpl;
	private final TaskRepository taskRepository;
	private final JobEntityRepository jobEntityRepository;

	public ManagerDbAccessService(ManagerCommonServiceImpl managerCommonServiceImpl, TaskRepository taskRepository, JobEntityRepository jobEntityRepository) {
		this.managerCommonServiceImpl = managerCommonServiceImpl;
		this.taskRepository = taskRepository;
		this.jobEntityRepository = jobEntityRepository;
	}

	/**
	 * 관리 DB 의 vconnid 목록. 관리자는 제한이 없으므로 null 을 돌려준다.
	 */
	public Set<String> manageableVconnids() {
		if (SecurityUtil.isAdmin()) {
			return null;
		}
		return managerCommonServiceImpl.selectdbList().stream()
				.map(DBConnectionResponseDTO::getVconnid)
				.collect(Collectors.toSet());
	}

	/** vconnid 가 모두 관리 DB 인지 확인한다. 빈 값은 건너뛴다 */
	public void checkVconnids(Collection<String> vconnids, String target) {
		List<String> values = new ArrayList<>();
		for (String vconnid : vconnids) {
			if (!StringUtils.isBlank(vconnid)) {
				values.add(vconnid.trim());
			}
		}
		if (values.isEmpty()) {
			return;
		}

		Set<String> manageable = manageableVconnids();
		if (manageable == null) {
			return;
		}

		for (String vconnid : values) {
			if (!manageable.contains(vconnid)) {
				throw denied(target, vconnid);
			}
		}
	}

	/** 작업이 다루는 DB 가 모두 관리 DB 인지 확인한다 */
	public void checkTask(String taskId) {
		if (StringUtils.isBlank(taskId)) {
			return;
		}
		TaskEntity task = taskRepository.findByTaskId(taskId);
		if (task == null) {
			return;
		}
		checkVconnids(taskVconnids(task), "task " + taskId);
	}

	/** 스케줄이 다루는 DB(백업 스케줄의 DB, 작업 실행 스케줄에 묶인 작업의 DB)가 모두 관리 DB 인지 확인한다 */
	private static final String TASK_JOB_GROUP = "TASK_EXECUTE_JOB";

	public void checkJob(String jobUid) {
		if (StringUtils.isBlank(jobUid)) {
			return;
		}
		JobEntity job = jobEntityRepository.findByJobUid(jobUid);
		if (job == null) {
			return;
		}

		// 작업 실행 스케줄의 VCONNID 는 DB 가 아니라 자리 값("task")이라 보지 않는다. 묶인 작업의 DB 는 아래에서 확인한다
		if (job.getJobDBConnection() != null && !TASK_JOB_GROUP.equals(job.getJobGroup())) {
			checkVconnids(List.of(job.getJobDBConnection().getVconnid()), "job " + jobUid);
		}
		checkTaskJobData(job.getJobData());
	}

	/**
	 * 작업 실행 스케줄의 jobData(TaskJobVO JSON)에 묶인 작업을 확인한다.
	 * 다른 스케줄의 jobData(백업 설정)는 mappedTaskList 가 없으므로 그대로 통과한다.
	 */
	public void checkTaskJobData(String jobData) {
		if (StringUtils.isBlank(jobData)) {
			return;
		}

		TaskJobVO taskJobVO;
		try {
			taskJobVO = DaraclUtils.jsonStringToObject(jobData, TaskJobVO.class, true);
		} catch (Exception e) {
			// 형식이 다른 jobData(백업 스케줄 등)는 작업 목록이 없다
			logger.debug("jobData is not task job data : {}", e.getMessage());
			return;
		}

		if (taskJobVO == null || taskJobVO.getMappedTaskList() == null) {
			return;
		}
		for (TaskExecutionVO item : taskJobVO.getMappedTaskList()) {
			if (item != null) {
				checkTask(item.getTaskId());
			}
		}
	}

	private static List<String> taskVconnids(TaskEntity task) {
		List<String> result = new ArrayList<>();
		if (task instanceof TaskSqlEntity sqlTask) {
			result.add(sqlTask.getVconnid());
		} else if (task instanceof TaskTransferEntity transferTask) {
			result.add(transferTask.getSourceVconnid());
			result.add(transferTask.getTargetVconnid());
		}
		return result;
	}

	private static VarsqlAccessDeniedException denied(String target, String vconnid) {
		logger.warn("manager db access denied userViewId : {}, target : {}, vconnid : {}", SecurityUtil.userViewId(), target, vconnid);
		return new VarsqlAccessDeniedException("manager db access denied : " + vconnid);
	}
}
