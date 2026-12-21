package com.varsql.web.constants;

public interface VarsqlJpaConstants {
	final String TABLE_SEQUENCE_NAME = "VTSEQUENCE";

	// Hibernate 5 의 GenerationType.AUTO 공용 시퀀스(증가 1).
	// Hibernate 6 은 기본 이름이 <테이블>_SEQ, 증가 50 으로 바뀌어 기존 스키마와 맞도록 명시한다.
	final String HIBERNATE_SEQUENCE_NAME = "hibernate_sequence";
}
