package com.varsql.web.dto.ai;

import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.util.SecurityUtil;

import lombok.Getter;
import lombok.Setter;

/**
 * AI SQL 요청(생성 / 수정 / 오류 수정 공통). 접속 db 는 로그인 사용자가 열 수 있는 것(conuid)만 쓴다.
 */
@Getter
@Setter
public class AiSqlRequestDTO extends DatabaseParamInfo {

	private String conuid;

	/** 요청 ID(질문 메시지 ID). 같은 요청을 다시 보내면 거부한다 */
	private String requestId;

	/** 쓸 모델(VTAI_MODEL). 없으면 기본 모델 */
	private String modelId;

	/** 질문 */
	private String message;

	/** 에디터의 현재 SQL */
	private String currentSql;

	/** 선택한 SQL 과 위치(currentSql 의 문자 위치, 끝은 끝 문자 다음) */
	private String selectedSql;
	private Integer selectionStart;
	private Integer selectionEnd;

	/** 화면에서 고른 테이블 */
	private String[] selectedTables;

	/** 수정 기준으로 고른 이전 답(ASSISTANT 메시지 ID) */
	private String baseMessageId;

	/** fix : 오류가 난 SQL 과 오류 메시지 */
	private String sql;
	private String errorMessage;

	public void setConuid(String conuid) {
		this.conuid = conuid;
		setDatabaseInfo(SecurityUtil.loginInfo().getDatabaseInfo().get(conuid));
	}
}
