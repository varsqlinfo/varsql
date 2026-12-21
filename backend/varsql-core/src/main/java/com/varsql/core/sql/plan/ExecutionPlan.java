package com.varsql.core.sql.plan;

import java.sql.Connection;
import java.sql.SQLException;

import com.varsql.core.sql.builder.SqlSource;

/**
 * DB 별 실행계획 제공자. DB 마다 실행계획을 얻는 방법이 달라 com.varsql.db.ext.{db} 에 구현을 둔다
 * (MetaBeanConfig.executionPlanBean). 구현이 없는 DB 는 ExecutionPlanOther(지원하지 않음)를 쓴다.
 */
public interface ExecutionPlan {

	/** 실행계획을 볼 수 있는 DB 인지 */
	boolean isSupported();

	/** 실제로 실행해서 얻는 계획(ANALYZE)을 볼 수 있는지 */
	boolean isAnalyzeSupported();

	/**
	 * 문장 하나의 실행계획.
	 * 커넥션의 트랜잭션은 부르는 쪽이 끝낸다(항상 rollback). 세션 설정을 바꾸는 구현은 끝나기 전에 되돌려 놓는다.
	 *
	 * @param conn 대상 DB 커넥션(autoCommit false)
	 * @param sqlSource 실행할 SQL(? 바인딩)과 파라미터
	 * @param analyze true 면 실제로 실행해서 얻는다(isAnalyzeSupported 일 때만)
	 */
	ExecutionPlanResult explain(Connection conn, SqlSource sqlSource, boolean analyze) throws SQLException;
}
