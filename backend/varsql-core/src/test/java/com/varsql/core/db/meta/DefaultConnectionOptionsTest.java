package com.varsql.core.db.meta;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Map;

import org.junit.jupiter.api.Test;

import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;

/**
 * DB 별 기본 커넥션 옵션은 각 DB 의 DBMeta 가 DBVersionInfo 로 정한다(접속 정보를 만드는 쪽에 DB 이름을 적어 두지 않는다)
 */
class DefaultConnectionOptionsTest {

	private static ConnectionInfo connInfo(DBVenderType type) {
		MetaControlBean bean = MetaControlFactory.getDbInstanceFactory(type);
		return ConnectionInfo.builder().connid("opt-test").type(type.getDbVenderName()).version(bean.getDefaultVenderVersion()).build();
	}

	/** ClickHouse : 트랜잭션 호출을 무시하는 속성이 모든 커넥션(풀 · 메타 조회)에 들어간다 */
	@Test
	void clickhouseIgnoresUnsupportedValuesOnEveryConnection() {
		ConnectionInfo connInfo = connInfo(DBVenderType.CLICKHOUSE);

		assertEquals(Map.of("jdbc_ignore_unsupported_values", "true"), connInfo.defaultConnectionOptions());
		assertEquals(Map.of("jdbc_ignore_unsupported_values", "true"), connInfo.metaConnectionOptions());
	}

	/** Oracle : LONG 컬럼도 fetchSize 로 읽는 속성은 메타 조회 커넥션에만 들어간다 */
	@Test
	void oracleFetchOptionIsMetaOnly() {
		ConnectionInfo connInfo = connInfo(DBVenderType.ORACLE);

		assertTrue(connInfo.defaultConnectionOptions().isEmpty());
		assertEquals(Map.of("oracle.jdbc.useFetchSizeWithLongColumn", "true"), connInfo.metaConnectionOptions());
	}

	/** 버전 구분이 없는 DB 는 옵션용 버전 정보를 줘도 화면의 버전 목록이 늘지 않는다 */
	@Test
	void noVersionEntryIsNotListed() {
		assertTrue(MetaControlFactory.getDbInstanceFactory(DBVenderType.CLICKHOUSE).getVenderVersionInfo().isEmpty());
		assertTrue(MetaControlFactory.getDbInstanceFactory(DBVenderType.ORACLE).getVenderVersionInfo().isEmpty());
	}

	/** 옵션을 정하지 않은 DB 와 버전 정보가 없는 접속(저장소 DB)은 빈 값이다 */
	@Test
	void emptyWhenNotDefined() {
		assertTrue(connInfo(DBVenderType.MYSQL).metaConnectionOptions().isEmpty());
		assertTrue(ConnectionInfo.builder().connid("no-version").build().metaConnectionOptions().isEmpty());
	}
}
