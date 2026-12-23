package com.varsql.web.model.entity.erd;

import org.hibernate.annotations.DynamicUpdate;

import com.varsql.web.model.base.AbstractAuditorModel;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 접속 db 별 ERD(화면에서 수정해 저장한 값). db 하나에 한 줄.
 */
@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = ErdEntity._TB_NAME)
public class ErdEntity extends AbstractAuditorModel {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTERD";

	@Id
	@Column(name = "VCONNID")
	private String vconnid;

	/** erd 값(json) */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "ERD_VAL")
	private String erdVal;

	/** 저장할 때마다 1 씩 늘어난다 */
	@Column(name = "VERSION")
	private long version;

	@Builder
	public ErdEntity(String vconnid, String erdVal, long version) {
		this.vconnid = vconnid;
		this.erdVal = erdVal;
		this.version = version;
	}
}
