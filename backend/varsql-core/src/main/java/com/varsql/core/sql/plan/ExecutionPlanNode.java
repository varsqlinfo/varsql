package com.varsql.core.sql.plan;

import java.util.ArrayList;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import lombok.Getter;
import lombok.Setter;

/** 실행계획의 한 단계(트리 노드) */
@Getter
@Setter
@JsonInclude(JsonInclude.Include.NON_NULL)
public class ExecutionPlanNode {
	/** DB 가 준 단계 번호(없으면 순번) */
	private String id;
	/** 작업(TABLE ACCESS FULL, Seq Scan, Nested Loops ...) */
	private String operation;
	/** 대상 객체(테이블 / 인덱스) */
	private String object;
	/** 예상 비용 */
	private Double cost;
	/** 예상 행 수 */
	private Double rows;
	/** 실제 행 수(ANALYZE) */
	private Double actualRows;
	/** 실제 걸린 시간 ms(ANALYZE) */
	private Double actualTime;
	/** 조건 등 부가 정보 */
	private String detail;
	/** 테이블 전체를 읽는 단계인지 */
	private boolean fullScan;
	private List<ExecutionPlanNode> children = new ArrayList<>();
}
