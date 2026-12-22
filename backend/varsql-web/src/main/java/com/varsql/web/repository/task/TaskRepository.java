package com.varsql.web.repository.task;

import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.support.QuerydslRepositorySupport;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import com.querydsl.core.types.dsl.BooleanExpression;
import com.querydsl.jpa.JPAExpressions;
import com.querydsl.jpa.JPQLQuery;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.task.TaskResponseDTO;
import com.varsql.web.model.entity.task.QTaskEntity;
import com.varsql.web.model.entity.task.QTaskSqlEntity;
import com.varsql.web.model.entity.task.QTaskTransferEntity;
import com.varsql.web.model.entity.task.TaskEntity;
import com.varsql.web.model.mapper.task.TaskMapper;
import com.varsql.web.repository.DefaultJpaRepository;

@Repository
public interface TaskRepository extends DefaultJpaRepository, JpaRepository<TaskEntity, String>, JpaSpecificationExecutor<TaskEntity>, TaskEntityCustom {
	
	TaskEntity findByTaskId(String taskId);
	
	@Transactional(readOnly = true , value=ResourceConfigConstants.APP_TRANSMANAGER)
	public class TaskEntityCustomImpl extends QuerydslRepositorySupport implements TaskEntityCustom {

		public TaskEntityCustomImpl() {
			super(TaskEntity.class);
		}
		
		@Override
		public Page<TaskResponseDTO> findAllByNameContaining(String keyword, Collection<String> vconnids, Pageable convertSearchInfoToPage) {
			if(vconnids != null && vconnids.isEmpty()) {
				return new PageImpl<>(Collections.emptyList(), convertSearchInfoToPage, 0);
			}
			final QTaskEntity taskEntity = QTaskEntity.taskEntity;
			
			JPQLQuery<TaskEntity> query = from(taskEntity)
					.select(taskEntity)
					.where(taskEntity.taskName.contains(keyword), manageableTask(taskEntity, vconnids));
			
			long totalCount = query.fetchCount();
			
			if(totalCount  < 1) {
				return new PageImpl<TaskResponseDTO>(Collections.emptyList(), convertSearchInfoToPage, totalCount);
			}
			
			List<TaskEntity> results = getQuerydsl().applyPagination(convertSearchInfoToPage, query).fetch();
			
			return new PageImpl<>(results.stream().map(item->{
				return TaskMapper.INSTANCE.toDto(item);
			}).collect(Collectors.toList()), convertSearchInfoToPage, totalCount);
		}

		/** SQL 작업은 vconnid, 이관 작업은 source / target 이 모두 vconnids 안에 있는 작업. vconnids 가 null 이면 조건 없음 */
		private static BooleanExpression manageableTask(QTaskEntity taskEntity, Collection<String> vconnids) {
			if (vconnids == null) {
				return null;
			}
			final QTaskSqlEntity sqlTask = QTaskSqlEntity.taskSqlEntity;
			final QTaskTransferEntity transferTask = QTaskTransferEntity.taskTransferEntity;

			return taskEntity.taskId.in(JPAExpressions.select(sqlTask.taskId).from(sqlTask).where(sqlTask.vconnid.in(vconnids)))
					.or(taskEntity.taskId.in(JPAExpressions.select(transferTask.taskId).from(transferTask)
							.where(transferTask.sourceVconnid.in(vconnids), transferTask.targetVconnid.in(vconnids))));
		}
	}
}

interface TaskEntityCustom {
	/** 이름으로 찾는다. vconnids 가 null 이 아니면 그 DB 의 작업만 돌려준다(매니저의 관리 DB) */
	Page<TaskResponseDTO> findAllByNameContaining(String keyword, Collection<String> vconnids, Pageable convertSearchInfoToPage);
}