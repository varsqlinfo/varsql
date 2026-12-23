package com.varsql.web.model.entity.erd;

import java.io.Serializable;
import java.time.LocalDateTime;

import com.varsql.web.constants.VarsqlJpaConstants;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.TableGenerator;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * ERD 이력. 저장할 때 바뀌기 전의 VTERD 한 줄을 그대로 옮긴다
 * (등록 / 수정 정보는 옮겨 온 값이라 audit 으로 채우지 않는다).
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = ErdHistoryEntity._TB_NAME)
public class ErdHistoryEntity implements Serializable {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTERD_HISTORY";

	@Id
	@TableGenerator(
		name = "erdHistoryIdGenerator"
		,table = VarsqlJpaConstants.TABLE_SEQUENCE_NAME
		,pkColumnValue = _TB_NAME
		,allocationSize = 1
	)
	@GeneratedValue(strategy = GenerationType.TABLE, generator = "erdHistoryIdGenerator")
	@Column(name = "HIST_SEQ", nullable = false)
	private long histSeq;

	@Column(name = "VCONNID")
	private String vconnid;

	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "ERD_VAL")
	private String erdVal;

	@Column(name = "VERSION")
	private long version;

	@Column(name = "REG_ID")
	private String regId;

	@Column(name = "REG_DT")
	private LocalDateTime regDt;

	@Column(name = "UPD_ID")
	private String updId;

	@Column(name = "UPD_DT")
	private LocalDateTime updDt;

	@Builder
	public ErdHistoryEntity(String vconnid, String erdVal, long version, String regId, LocalDateTime regDt, String updId, LocalDateTime updDt) {
		this.vconnid = vconnid;
		this.erdVal = erdVal;
		this.version = version;
		this.regId = regId;
		this.regDt = regDt;
		this.updId = updId;
		this.updDt = updDt;
	}
}
