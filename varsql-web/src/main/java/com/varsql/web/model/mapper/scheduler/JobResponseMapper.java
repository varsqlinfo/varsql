package com.varsql.web.model.mapper.scheduler;

import org.mapstruct.Mapper;
import org.mapstruct.factory.Mappers;

import com.varsql.web.dto.scheduler.JobResponseDTO;
import com.varsql.web.model.entity.scheduler.TriggersEntity;
import com.varsql.web.model.mapper.GenericMapper;
import com.varsql.web.model.mapper.IgnoreUnmappedMapperConfig;

@Mapper(componentModel = "spring", config = IgnoreUnmappedMapperConfig.class)
public interface JobResponseMapper extends GenericMapper<JobResponseDTO, TriggersEntity> {
	JobResponseMapper INSTANCE = Mappers.getMapper( JobResponseMapper.class );
}