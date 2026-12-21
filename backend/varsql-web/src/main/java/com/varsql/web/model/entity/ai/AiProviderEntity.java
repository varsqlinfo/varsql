package com.varsql.web.model.entity.ai;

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
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * AI 서비스 제공자(VTAI_PROVIDER). API_KEY 는 암호화한 값만 둔다.
 */
@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = AiProviderEntity._TB_NAME)
public class AiProviderEntity extends AbstractAuditorModel {

	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTAI_PROVIDER";

	@Id
	@GenericGenerator(name = "aiProviderIdGenerator", strategy = "com.varsql.web.model.id.generator.AppUUIDGenerator", parameters = {
			@Parameter(name = "prefix", value = "") })
	@GeneratedValue(generator = "aiProviderIdGenerator")
	@Column(name = "PROVIDER_ID")
	private String providerId;

	@Column(name = "PROVIDER_CODE")
	private String providerCode;

	@Column(name = "PROVIDER_NAME")
	private String providerName;

	@Column(name = "API_BASE_URL")
	private String apiBaseUrl;

	/** 암호화한 API Key */
	@Column(name = "API_KEY")
	private String apiKey;

	@Column(name = "API_VERSION")
	private String apiVersion;

	@Column(name = "ENABLED_YN")
	@Convert(converter = BooleanToYnConverter.class)
	private boolean enabledYn;

	@Column(name = "SORT_ORDER")
	private Integer sortOrder;

	@Column(name = "DESCRIPTION")
	private String description;

	@Builder
	public AiProviderEntity(String providerId, String providerCode, String providerName, String apiBaseUrl, String apiKey,
			String apiVersion, boolean enabledYn, Integer sortOrder, String description) {
		this.providerId = providerId;
		this.providerCode = providerCode;
		this.providerName = providerName;
		this.apiBaseUrl = apiBaseUrl;
		this.apiKey = apiKey;
		this.apiVersion = apiVersion;
		this.enabledYn = enabledYn;
		this.sortOrder = sortOrder;
		this.description = description;
	}

	public final static String PROVIDER_ID = "providerId";
	public final static String PROVIDER_CODE = "providerCode";
	public final static String PROVIDER_NAME = "providerName";
	public final static String ENABLED_YN = "enabledYn";
	public final static String SORT_ORDER = "sortOrder";
}
