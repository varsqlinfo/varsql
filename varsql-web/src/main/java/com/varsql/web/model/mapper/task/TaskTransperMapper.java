package com.varsql.web.model.mapper.task;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.factory.Mappers;

import com.varsql.web.dto.task.TaskTransperResponseDTO;
import com.varsql.web.model.entity.task.TaskTransperEntity;
import com.varsql.web.model.mapper.GenericMapper;
import com.varsql.web.model.mapper.IgnoreUnmappedMapperConfig;

@Mapper(componentModel = "spring", config = IgnoreUnmappedMapperConfig.class)
public interface TaskTransperMapper extends GenericMapper<TaskTransperResponseDTO, TaskTransperEntity> {
	TaskTransperMapper INSTANCE = Mappers.getMapper( TaskTransperMapper.class );
	
	@Mapping(source = "taskTransperEntity.sourceDBConnection.vname", target = "sourceVname")
	@Mapping(source = "taskTransperEntity.targetDBConnection.vname", target = "targetVname")
	TaskTransperResponseDTO toDto(TaskTransperEntity taskTransperEntity);
}