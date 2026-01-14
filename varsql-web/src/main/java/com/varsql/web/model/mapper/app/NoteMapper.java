package com.varsql.web.model.mapper.app;

import org.mapstruct.AfterMapping;
import org.mapstruct.Mapper;
import org.mapstruct.MappingTarget;
import org.mapstruct.factory.Mappers;

import com.varsql.web.dto.user.NoteResponseDTO;
import com.varsql.web.model.entity.app.NoteEntity;
import com.varsql.web.model.entity.user.RegInfoEntity;
import com.varsql.web.model.mapper.GenericMapper;
import com.varsql.web.model.mapper.IgnoreUnmappedMapperConfig;

@Mapper(componentModel = "spring", config = IgnoreUnmappedMapperConfig.class)
public interface NoteMapper extends GenericMapper<NoteResponseDTO, NoteEntity> {
	NoteMapper INSTANCE = Mappers.getMapper( NoteMapper.class );
	
	@AfterMapping
    default void handleRegInfoDefault(NoteEntity source, @MappingTarget NoteResponseDTO target) {
        if (source.getRegInfo() == null) {
            target.setRegUserInfo(RegInfoEntity.ofNullable(null, source.getRegId()).getUname());
        } else {
        	target.setRegUserInfo(source.getRegInfo().getUname()+"("+source.getRegInfo().getUid()+")");
        }
    }
}