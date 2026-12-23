package com.varsql.web.model.entity.ai;

import java.io.Serializable;
import java.time.LocalDateTime;

import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * AI SQL 대화 이력(VTAI_CHAT_MESSAGE). 사용자(VIEWID) + 접속 db(VCONNID) 가 대화방 하나다.
 */
@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = AiChatMessageEntity._TB_NAME)
public class AiChatMessageEntity implements Serializable {
	private static final long serialVersionUID = 1L;

	public final static String _TB_NAME = "VTAI_CHAT_MESSAGE";

	public final static String ROLE_USER = "USER";
	public final static String ROLE_ASSISTANT = "ASSISTANT";

	public final static String STATUS_PENDING = "PENDING";
	public final static String STATUS_COMPLETED = "COMPLETED";
	public final static String STATUS_FAILED = "FAILED";

	@Id
	@Column(name = "MESSAGE_ID")
	private String messageId;

	@Column(name = "VIEWID", updatable = false)
	private String viewid;

	@Column(name = "VCONNID", updatable = false)
	private String vconnid;

	@Column(name = "`ROLE`", updatable = false)
	private String role;

	@Column(name = "KIND", updatable = false)
	private String kind;

	/** 내용(JSON 객체 문자열) */
	@JdbcTypeCode(SqlTypes.LONGVARCHAR)
	@Column(name = "CONTENT")
	private String content;

	@Column(name = "MODEL_ID")
	private String modelId;

	@Column(name = "STATUS")
	private String status;

	@Column(name = "TOKEN_COUNT")
	private int tokenCount;

	@Column(name = "REG_DT", updatable = false)
	private LocalDateTime regDt;
}
