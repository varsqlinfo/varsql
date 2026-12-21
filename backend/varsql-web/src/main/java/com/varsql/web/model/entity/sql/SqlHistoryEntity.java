package com.varsql.web.model.entity.sql;

import java.sql.Timestamp;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import org.hibernate.annotations.GenericGenerator;
import org.hibernate.annotations.NotFound;
import org.hibernate.annotations.NotFoundAction;
import org.hibernate.annotations.Parameter;

import com.varsql.web.model.entity.user.RegInfoEntity;
import com.varsql.web.model.id.generator.AppUUIDGenerator;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Entity
@NoArgsConstructor
@Table(name = SqlHistoryEntity._TB_NAME)
public class SqlHistoryEntity{
	public final static String _TB_NAME="VTSQL_HISTORY";
	
	@Id
	@GenericGenerator(name = "historyidGenerator"
		, strategy = "com.varsql.web.model.id.generator.AppUUIDGenerator"
		, parameters = @Parameter(
            name = AppUUIDGenerator.PREFIX_PARAMETER,
            value = ""
		)
	)
    @GeneratedValue(generator = "historyidGenerator")
	@Column(name ="HISTORYID")
	private String historyid;
	
	
	@Column(name ="VCONNID")
	private String vconnid;

	@Column(name ="VIEWID")
	private String viewid;

	@Column(name ="START_TIME")
	private Timestamp startTime;

	@Column(name ="END_TIME")
	private Timestamp endTime;

	@Column(name ="DELAY_TIME")
	private int delayTime;

	@Column(name ="LOG_SQL")
	private String logSql;

	@Column(name ="USR_IP")
	private String usrIp;

	@Column(name ="ERROR_LOG")
	private String errorLog;
	
	// 삭제된 사용자의 이력도 SQL 로그에 보이도록 사용자가 없으면 null 로 둔다
	@NotFound(action = NotFoundAction.IGNORE)
	@OneToOne(fetch = FetchType.LAZY)
	@JoinColumn(name = "VIEWID", nullable = false, insertable =false, updatable =false)
	private RegInfoEntity regInfo;

	@Builder
	public SqlHistoryEntity(String vconnid, String viewid, String historyid, Timestamp startTime, Timestamp endTime, int delayTime, String logSql, String usrIp, String errorLog) {
		this.vconnid = vconnid;
		this.viewid = viewid;
		this.historyid = historyid;
		this.startTime = startTime;
		this.endTime = endTime;
		this.delayTime = delayTime;
		this.logSql = logSql;
		this.usrIp = usrIp;
		this.errorLog = errorLog;

	}
	public final static String VCONNID="vconnid";

	public final static String VIEWID="viewid";

	public final static String HISTORYID="historyid";

	public final static String START_TIME="startTime";

	public final static String END_TIME="endTime";

	public final static String DELAY_TIME="delayTime";

	public final static String LOG_SQL="logSql";

	public final static String USR_IP="usrIp";

	public final static String ERROR_LOG="errorLog";

}