package com.varsql.web.model.entity.code;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.GenericGenerator;
import org.hibernate.annotations.Parameter;

import com.varsql.web.model.base.AbstractAuditorModel;
import com.varsql.web.model.converter.BooleanToYnConverter;

import jakarta.persistence.Column;
import jakarta.persistence.Convert;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * 공통코드(VTCODE). 코드 아래에 하위 코드를 둘 수 있다.
 * GRP_CODE_ID 는 상위 코드의 CODE_ID 이고, 최상위 코드는 {@link #ROOT_ID} 를 쓴다.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@DynamicUpdate
@Table(name = CommonCodeEntity._TB_NAME)
public class CommonCodeEntity extends AbstractAuditorModel {

	private static final long serialVersionUID = 1L;

	public static final String _TB_NAME = "VTCODE";

	/** 최상위 코드의 GRP_CODE_ID */
	public static final String ROOT_ID = "ROOT";

	@Id
	@GenericGenerator(name = "commonCodeIdGenerator", strategy = "com.varsql.web.model.id.generator.AppUUIDGenerator", parameters = {
			@Parameter(name = "prefix", value = "") })
	@GeneratedValue(generator = "commonCodeIdGenerator")
	@Column(name = "CODE_ID")
	private String codeId;

	/** 상위 코드의 CODE_ID. 최상위는 ROOT */
	@Column(name = "GRP_CODE_ID")
	private String grpCodeId;

	@Column(name = "CODE")
	private String code;

	@Column(name = "CODE_NAME")
	private String codeName;

	/** 코드 식별명. 전체에서 하나뿐이다(UK) */
	@Column(name = "CODE_KEY")
	private String codeKey;

	@Column(name = "SORT_ORDER")
	private Integer sortOrder;

	@Column(name = "CODE_DESC")
	private String codeDesc;

	@Column(name = "DATA_SHORT1")
	private String dataShort1;

	@Column(name = "DATA_SHORT2")
	private String dataShort2;

	@Column(name = "DATA_SHORT3")
	private String dataShort3;

	@Column(name = "DATA_MID1")
	private String dataMid1;

	@Column(name = "DATA_MID2")
	private String dataMid2;

	@Column(name = "DATA_MID3")
	private String dataMid3;

	@Column(name = "DATA_LONG1")
	private String dataLong1;

	@Column(name = "DATA_LONG2")
	private String dataLong2;

	@Column(name = "DATA_LONG3")
	private String dataLong3;

	@Column(name = "USE_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean useYn = true;

	/** 시스템이 등록한 코드. 지울 수 없다 */
	@Column(name = "SYSTEM_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean systemYn = false;
}
