package com.varsql.web.model.entity.db;

import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import com.fasterxml.jackson.annotation.JsonBackReference;
import com.varsql.web.model.base.AbstractRegAuditorModel;
import com.varsql.web.model.id.DBGroupIdNVconnIdID;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@SuppressWarnings("serial")
@Getter
@Setter
@Entity
@NoArgsConstructor
@IdClass(DBGroupIdNVconnIdID.class)
@Table(name = DBGroupMappingDbEntity._TB_NAME)
public class DBGroupMappingDbEntity extends AbstractRegAuditorModel{
	public final static String _TB_NAME="VTDATABASE_GROUP_DB";
	
	@Id
	private String groupId;
	
	@Id
	private String vconnid;
	
	@JsonBackReference
	@ManyToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "GROUP_ID", updatable = false, insertable = false)
	private DBGroupEntity groupDbEntity;
	
	// 그룹 커넥션 정보를 얻기 위한 것
	@ManyToOne(fetch = FetchType.LAZY)
	@JsonBackReference
	@JoinColumn(name = "VCONNID", nullable = false, insertable =false, updatable =false)
	private DBConnectionEntity connInfo;

	@Builder
	public DBGroupMappingDbEntity(String groupId, String vconnid, DBGroupEntity groupDbEntity, DBConnectionEntity connInfo) {
		this.groupId = groupId;
		this.vconnid = vconnid;
		this.groupDbEntity = groupDbEntity;
		this.connInfo = connInfo;
	}
	
	public final static String JOIN_CONNINFO="connInfo";
	
	public final static String GROUP_ID="groupId";

	public final static String VCONNID="vconnid";
	
	public final static String SORT_VNAME = JOIN_CONNINFO +'.'+ DBConnectionEntity.VNAME;
	
}