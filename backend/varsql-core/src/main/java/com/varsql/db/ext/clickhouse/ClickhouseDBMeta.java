package com.varsql.db.ext.clickhouse;

import java.util.Map;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.meta.DBVersionInfo;
import com.varsql.core.db.meta.MapperObjectDBMeta;
import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.valueobject.ServiceObject;

/**
 * ClickHouse 메타 정보.
 * 테이블 / 뷰를 JDBC 표준 메타로 읽는다. DB(database)가 스키마 자리에 들어간다.
 * 인덱스 · 트리거 · 시퀀스 · 프로시저는 ClickHouse 에 없어 메뉴에 두지 않는다.
 */
public class ClickhouseDBMeta extends MapperObjectDBMeta {

	/**
	 * 기본 커넥션 옵션.
	 * ClickHouse 는 트랜잭션이 없어 드라이버(clickhouse-jdbc 0.11)가 setAutoCommit(false) 에서 예외를 낸다. 메타 조회(MyBatis 세션)와 SQL 실행이 autoCommit 을 끄므로
	 * 지원하지 않는 호출을 무시하는 속성이 없으면 작업 화면이 열리지 않는다(2026-12-26 ClickHouse 26.8 에서 확인)
	 */
	private static final Map<String, String> DEFAULT_CONNECTION_OPTIONS = Map.of("jdbc_ignore_unsupported_values", "true");

	public ClickhouseDBMeta(MetaControlBean dbInstanceFactory) {
		super(dbInstanceFactory
			, new ServiceObject[] {
				new ServiceObject(DBObjectType.TABLE)
				, new ServiceObject(DBObjectType.VIEW)
			}
			, new DBVersionInfo[] {
				DBVersionInfo.builder(NO_VERSION, NO_VERSION, NO_VERSION).defultFlag(true).defaultConnectionOptions(DEFAULT_CONNECTION_OPTIONS).build()
			}
		);
	}
}
