package com.varsql.web.model.entity.db;

import java.sql.Timestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;

import com.varsql.web.constants.VarsqlJpaConstants;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@NoArgsConstructor
@Entity
@Table(name = DBConnHistEntity._TB_NAME)
public class DBConnHistEntity{
	public final static String _TB_NAME="VTDATABASE_CONN_HIST";
	
	@Id
    @SequenceGenerator(name = "DBConnHistEntityIdGenerator", sequenceName = VarsqlJpaConstants.HIBERNATE_SEQUENCE_NAME, allocationSize = 1)
	@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "DBConnHistEntityIdGenerator")
	@Column(name ="LOG_PK")
	private Long logPk;
	
	@Column(name ="VCONNID")
	private String vconnid;

	@Column(name ="VIEWID")
	private String viewid;

	@Column(name ="CONN_TIME")
	private Timestamp connTime;

	@Column(name ="REQ_URL")
	private String reqUrl;

	@Builder
	public DBConnHistEntity(String vconnid, String viewid, Timestamp connTime, String reqUrl) {
		this.vconnid = vconnid;
		this.viewid = viewid;
		this.connTime = connTime;
		this.reqUrl = reqUrl;

	}
	
	public final static String VCONNID="vconnid";

	public final static String VIEWID="viewid";

	public final static String CONN_TIME="connTime";

	public final static String REQ_URL="reqUrl";

}