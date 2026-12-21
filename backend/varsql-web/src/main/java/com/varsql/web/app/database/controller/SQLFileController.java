package com.varsql.web.app.database.controller;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.utils.HttpUtils;
import com.varsql.web.app.database.service.SQLFileServiceImpl;
import com.varsql.web.dto.sql.SqlFileRequestDTO;

import lombok.RequiredArgsConstructor;

/**
 * sql 파일(저장한 sql, sql 탭) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/sql-files). 서비스 로직은 그대로 쓴다.
 * 요청 값은 기존과 같이 form / query 파라미터로 받는다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/sql-files")
@RequiredArgsConstructor
public class SQLFileController {

	private final SQLFileServiceImpl sqlFileServiceImpl;

	/** 저장한 sql 목록. 파라미터: searchValue */
	@GetMapping
	public ResponseResult<?> sqlList(SqlFileRequestDTO sqlParamInfo, HttpServletRequest req) throws Exception {
		return sqlFileServiceImpl.selectSqlFileList(sqlParamInfo, HttpUtils.getServletRequestParam(req));
	}

	/**
	 * sql 저장. 파라미터: mode(newfile, moveTab, addTab, delTab, viewTab ...), sqlId, sqlTitle, sqlCont, sqlParam, editorCursor ...
	 * 기존과 같이 mode 로 저장 / 탭 이동 / 탭 추가 등을 나눈다.
	 */
	@PostMapping
	public ResponseResult<?> saveSql(SqlFileRequestDTO sqlParamInfo, HttpServletRequest req) throws Exception {
		return sqlFileServiceImpl.saveSql(sqlParamInfo, HttpUtils.getServletRequestParam(req));
	}

	/** 열린 sql 탭 모두 저장. 파라미터: sqlIdArr, {sqlId}, {sqlId}_param, {sqlId}_cursor */
	@PostMapping("/save-all")
	public ResponseResult<?> saveAllSql(SqlFileRequestDTO sqlParamInfo, HttpServletRequest req) throws Exception {
		return sqlFileServiceImpl.saveAllSql(sqlParamInfo, HttpUtils.getServletRequestParam(req));
	}

	/** 열린 sql 탭 목록 */
	@GetMapping("/tabs")
	public ResponseResult<?> sqlFileTab(SqlFileRequestDTO sqlParamInfo) throws Exception {
		return sqlFileServiceImpl.selectSqlFileTabList(sqlParamInfo);
	}

	/** sql 파일 상세 */
	@GetMapping("/{sqlId}")
	public ResponseResult<?> sqlFileDetailInfo(SqlFileRequestDTO sqlParamInfo) throws Exception {
		return sqlFileServiceImpl.sqlFileDetailInfo(sqlParamInfo);
	}

	/** sql 정보 삭제. 파라미터: sqlId(경로), mode, len ... (기존 delSqlSaveInfo 와 같음) */
	@DeleteMapping("/{sqlId}")
	public ResponseResult<?> delSqlSaveInfo(SqlFileRequestDTO sqlParamInfo, HttpServletRequest req) throws Exception {
		return sqlFileServiceImpl.deleteSqlSaveInfo(sqlParamInfo, HttpUtils.getServletRequestParam(req));
	}
}
