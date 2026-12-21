package com.varsql.core.sql.mapping;


import java.util.Map;

import com.daracl.sql.dynamic.DynamicSqlParameter;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.type.SQLDataType;

public class ParameterMapping {
	private String property;
	private SQLDataType dataType;
	private ParameterMode mode;

	/** DynamicSqlUtil 이 요청 파라미터로 확정한 바인딩 값(foreach 항목 포함). valueBound 가 false 면 요청 파라미터에서 property 로 찾는다 */
	private Object value;
	private boolean valueBound;

	private ParameterMapping() {
	}

	/**
	 * DynamicSqlUtil 파라미터 -> ParameterMapping.
	 * 타입은 #{name,dataType=...} / #{name,jdbcType=...} 로 명시했을 때만 쓴다(값에서 추정한 타입은 쓰지 않고 setObject 로 바인딩한다).
	 */
	public static ParameterMapping of(DBVenderType dbType, DynamicSqlParameter parameter) {
		ParameterMapping parameterMapping = new ParameterMapping();

		parameterMapping.property = parameter.property();
		parameterMapping.value = parameter.value();
		parameterMapping.valueBound = true;

		Map<String, String> options = parameter.options();
		if (options != null) {
			String dataType = options.containsKey("dataType") ? options.get("dataType") : options.get("jdbcType");
			if (dataType != null && !dataType.isBlank()) {
				parameterMapping.dataType = SQLDataType.getSQLDataType(dbType, dataType.trim());
			}

			String mode = options.get("mode");
			if (mode != null && !mode.isBlank()) {
				parameterMapping.mode = ParameterMode.getParameterMode(mode.trim());
			}
		}

		return parameterMapping;
	}

	public Object getValue() {
		return value;
	}

	public boolean isValueBound() {
		return valueBound;
	}

	public String getProperty() {
		return property;
	}

	public SQLDataType getDataType() {
		return dataType;
	}

	public ParameterMode getMode() {
		return mode;
	}

	@Override
	public String toString() {
		StringBuilder sb = new StringBuilder(this.getClass().getSimpleName());

		sb.append(" property='").append(this.property).append('\'');
		sb.append(", mode='").append(this.mode).append('\'');
		sb.append(", dataType='").append(this.dataType).append('\'');
		return sb.toString();
	}

}
