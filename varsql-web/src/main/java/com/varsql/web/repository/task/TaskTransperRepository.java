package com.varsql.web.repository.task;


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

import com.querydsl.core.types.Projections;
import com.querydsl.jpa.JPQLQuery;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.task.TaskTransperResponseDTO;
import com.varsql.web.model.entity.db.QDBConnectionViewEntity;
import com.varsql.web.model.entity.task.QTaskTransperEntity;
import com.varsql.web.model.entity.task.TaskEntity;
import com.varsql.web.model.entity.task.TaskTransperEntity;
import com.varsql.web.model.mapper.task.TaskTransperMapper;
import com.varsql.web.repository.DefaultJpaRepository;

import lombok.Getter;

@Repository
public interface TaskTransperRepository extends DefaultJpaRepository, JpaRepository<TaskTransperEntity, String>, JpaSpecificationExecutor<TaskTransperEntity>, TaskTransperEntityCustom  {

	TaskTransperEntity findByTaskId(String taskId);
	
	@Transactional(readOnly = true , value=ResourceConfigConstants.APP_TRANSMANAGER)
	public class TaskTransperEntityCustomImpl extends QuerydslRepositorySupport implements TaskTransperEntityCustom {

		public TaskTransperEntityCustomImpl() {
			super(TaskTransperEntity.class);
		}
		
		@Override
		public Page<TaskTransperResponseDTO> findAllByNameContaining(String keyword, Pageable convertSearchInfoToPage) {
			final QTaskTransperEntity taskTransperEntity = QTaskTransperEntity.taskTransperEntity;
			final QDBConnectionViewEntity dbConnectionViewEntity = QDBConnectionViewEntity.dBConnectionViewEntity; 
			final QDBConnectionViewEntity dbConnectionViewEntity2 = QDBConnectionViewEntity.dBConnectionViewEntity; 
			
			JPQLQuery<TaskTransperEntityResultVO> query = from(taskTransperEntity)
					.innerJoin(dbConnectionViewEntity).on(taskTransperEntity.sourceVconnid.eq(dbConnectionViewEntity.vconnid))
					.innerJoin(dbConnectionViewEntity2).on(taskTransperEntity.targetVconnid.eq(dbConnectionViewEntity2.vconnid))
					.select(Projections.constructor(TaskTransperEntityResultVO.class, taskTransperEntity))
					.where(taskTransperEntity.taskName.contains(keyword));
			
			long totalCount = query.fetchCount();
			
			if(totalCount  < 1) {
				return new PageImpl<>(Collections.EMPTY_LIST, convertSearchInfoToPage, totalCount);
			}
			
			List<TaskTransperEntityResultVO> results = getQuerydsl().applyPagination(convertSearchInfoToPage, query).fetch();
			
			return new PageImpl<>(results.stream().map(item->{
				return TaskTransperMapper.INSTANCE.toDto(item.getTaskTransperEntity());
			}).collect(Collectors.toList()), convertSearchInfoToPage, totalCount);
		}
		
		@Override
		public TaskTransperResponseDTO findTaskInfo(String taskId) {
			final QTaskTransperEntity taskTransperEntity = QTaskTransperEntity.taskTransperEntity;
			
			TaskTransperEntityResultVO customVo = from(taskTransperEntity)
			.select(Projections.constructor(TaskTransperEntityResultVO.class, taskTransperEntity))
			.where(taskTransperEntity.taskId.contains(taskId)).fetchOne();
			
			return TaskTransperMapper.INSTANCE.toDto(customVo.getTaskTransperEntity());
		}

	}
	
	@Getter
	public class TaskTransperEntityResultVO{
		private TaskEntity taskEntity;
		private TaskTransperEntity taskTransperEntity;
		
		public TaskTransperEntityResultVO( TaskTransperEntity taskTransperEntity) {
			this.taskTransperEntity = taskTransperEntity; 
		}
	}
}

interface TaskTransperEntityCustom {
	Page<TaskTransperResponseDTO> findAllByNameContaining(String keyword, Pageable convertSearchInfoToPage);
	TaskTransperResponseDTO findTaskInfo(String taskID);
}