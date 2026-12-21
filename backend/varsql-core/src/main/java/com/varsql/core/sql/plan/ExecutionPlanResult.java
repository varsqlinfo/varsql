package com.varsql.core.sql.plan;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Getter;
import lombok.Setter;

/**
 * 실행계획 결과. DB 가 주는 형태가 달라 있는 것만 채운다.
 * <ul>
 *   <li>nodes : 트리(작업 / 객체 / 비용 / 행 수)</li>
 *   <li>columns + rows : DB 가 표로 준 원본</li>
 *   <li>text : DB 가 글로 준 원본</li>
 * </ul>
 */
@Getter
@Setter
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ExecutionPlanResult {
	/** 실행계획을 구한 SQL */
	private String sql;
	private String dbType;
	/** 실제로 실행해서 얻은 계획인지 */
	private boolean analyze;
	private List<ExecutionPlanNode> nodes = new ArrayList<>();
	private List<String> columns;
	private List<Map<String, Object>> rows;
	private String text;
}
