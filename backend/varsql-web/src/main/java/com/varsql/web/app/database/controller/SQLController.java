package com.varsql.web.app.database.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.database.service.SQLServiceImpl;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.dto.db.SqlExecuteDTO;
import com.varsql.web.dto.sql.SqlGridDownloadInfo;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 *
 * @FileName  : SQLController.java
 * @프로그램 설명 :  sql 실행 / 포맷 / 내보내기 REST API
 * @Date      : 2015. 6. 22.
 * @작성자      : ytkim
 * @변경이력 :
 *   2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/sql). 실행 로직(SQLServiceImpl)은 그대로 쓴다.
 */
/*
 * 요청 값은 기존과 같이 form 파라미터로 받는다: sql, sqlParam(JSON 문자열), limit, schema, requid$$ ...
 * conuid 는 경로 변수에서 SqlExecuteDTO.setConuid 로 바인딩되어 로그인 사용자의 DB 정보를 찾는다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/sql")
@RequiredArgsConstructor
public class SQLController {

	private final Logger logger = LoggerFactory.getLogger(SQLController.class);

	private final SQLServiceImpl sqlServiceImpl;

	/**
	 * sql 실행. 성공: body.list(결과 목록), 실패: header.resultCode / resultMessage + body.item(오류 sql) + body.metadata.errorLine
	 */
	@PostMapping("/execute")
	public ResponseResult<?> sqlExecute(SqlExecuteDTO sqlExecuteInfo, HttpServletRequest req) throws Exception {
		logger.debug("sqlData , :{}" , sqlExecuteInfo);
		return sqlServiceImpl.sqlExecute(sqlExecuteInfo, VarsqlUtils.getClientIp(req));
	}

	/**
	 * 실행계획. 파라미터: sql, sqlParam, analyze(true 면 실제로 실행해서 얻는다. 조회 문장만).
	 * 성공: body.list(문장별 계획: nodes 트리 / columns + rows 표 / text 글), 실패: sqlExecute 와 같은 형식
	 */
	@PostMapping("/explain")
	public ResponseResult<?> sqlExplain(SqlExecuteDTO sqlExecuteInfo, @RequestParam(value = "analyze", required = false, defaultValue = "false") boolean analyze) throws Exception {
		return sqlServiceImpl.sqlExplain(sqlExecuteInfo, analyze);
	}

	/**
	 * sql 포맷. 파라미터: sql, formatType(varsql 이면 varsql formatter),
	 * 포맷 설정(선택. VarsqlFormatOption.KEYS: keywordCase, indentSize, useTabs, commaPosition, logicalOperatorNewline, maxInlineWidth, linesBetweenStatements, keepComments)
	 */
	@PostMapping("/format")
	public ResponseResult<?> sqlFormat(SqlExecuteDTO sqlExecuteInfo, HttpServletRequest req) throws Exception {
		sqlExecuteInfo.addCustom("formatType", HttpUtils.getString(req, "formatType"));
		for (String key : com.varsql.core.sql.format.VarsqlFormatOption.KEYS) {
			String value = req.getParameter(key);
			if (value != null) {
				sqlExecuteInfo.addCustom(key, value);
			}
		}
		return sqlServiceImpl.sqlFormat(sqlExecuteInfo);
	}

	/** 조회 결과 파일 내보내기. 결과: body.item(다운로드 url) */
	@PostMapping("/export")
	public ResponseResult<?> dataExport(SqlExecuteDTO sqlExecuteInfo, HttpServletRequest req ,HttpServletResponse response) throws Exception {
		return sqlServiceImpl.dataExport(HttpUtils.getServletRequestParam(req), sqlExecuteInfo, req, response);
	}

	/** 결과 그리드 다운로드(파일 응답) */
	@PostMapping("/grid-download")
	public void gridDownload(SqlGridDownloadInfo sqlGridDownloadInfo, HttpServletRequest req ,HttpServletResponse response) throws Exception {
		sqlServiceImpl.gridDownload(sqlGridDownloadInfo, req, response);
	}

	/** 실행 취소. 파라미터: requid$$ */
	@PostMapping("/cancel")
	public ResponseResult<?> requestCancel(@RequestParam(value = HttpParamConstants.REQ_UID, required = true) String requestUid) throws Exception {
		return VarsqlUtils.getResponseResultItemOne(sqlServiceImpl.requestCancel(requestUid));
	}
}
