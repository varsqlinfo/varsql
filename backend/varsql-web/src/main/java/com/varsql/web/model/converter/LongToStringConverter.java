package com.varsql.web.model.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

/**
 * 숫자(long) 필드를 문자열 칼럼에 저장한다.
 * VTBOARD_COMMENT.ARTICLE_ID 처럼 칼럼은 VARCHAR 인데 엔티티는 long 인 곳에 쓴다.
 * 숫자로 그대로 보내면 H2 / Oracle / MySQL 은 알아서 바꿔 비교하지만, PostgreSQL 은
 * "operator does not exist: character varying = bigint" 로 실패한다(2026-12-24 PostgreSQL 17 에서 발생).
 * 저장되는 값은 이전과 같다(숫자를 문자열로 바꾼 값).
 */
@Converter
public class LongToStringConverter implements AttributeConverter<Long, String> {

	@Override
	public String convertToDatabaseColumn(Long attribute) {
		return attribute == null ? null : String.valueOf(attribute);
	}

	@Override
	public Long convertToEntityAttribute(String dbData) {
		if (dbData == null || dbData.isBlank()) {
			return 0L;
		}
		return Long.valueOf(dbData.trim());
	}
}
