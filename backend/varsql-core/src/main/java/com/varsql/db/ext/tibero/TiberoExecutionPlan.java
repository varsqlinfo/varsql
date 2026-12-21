package com.varsql.db.ext.tibero;

import com.varsql.db.ext.oracle.OracleExecutionPlan;

/**
 * Tibero 실행계획(예상). Oracle 과 같은 방식(EXPLAIN PLAN FOR + PLAN_TABLE)이다.
 * PLAN_TABLE 이 없는 버전 / 계정에서는 DB 오류가 그대로 나온다.
 */
public class TiberoExecutionPlan extends OracleExecutionPlan {

	@Override
	protected String displaySql() {
		return "SELECT * FROM TABLE(DBMS_XPLAN.DISPLAY('PLAN_TABLE', ?))";
	}
}
