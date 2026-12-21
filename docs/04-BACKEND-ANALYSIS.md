# 04. Backend 분석 (AS-IS)

## 1. Controller 현황

총 51개 Controller(+`CommonControllerAdvice`, `GlobalExceptionHandler`). 대부분 한 클래스에 **JSP 화면 반환 메서드와 JSON(`ResponseResult`) 반환 메서드가 혼재**한다. 전체 매핑 목록은 02 문서 참조.

응답 형식: `com.vartech.common.app.beans.ResponseResult` (vartech-common jar). React 전환 시 이 형식을 유지할지, 신규 `ApiResponse`(success/data/error code/message/page/meta)로 감쌀지 결정 필요 → 기존 JSON 응답 필드를 유지하는 쪽을 1안으로 한다(기존 JS 와 병행 운영 가능).

## 2. SQL 실행 경로 (D06)

`SQLController#/sql/base/execute` → `SQLServiceImpl.sqlExecute(SqlExecuteDTO, ip)`:

1. `SqlSourceBuilder.parseResponseResult(sql, param, DBVenderType)` 로 SQL 분리·파라미터 바인딩 파싱.
2. limit: 0 이하이면 `SqlDataConstants.DEFAULT_LIMIT_ROW_COUNT`, **ADMIN 이 아니면 `dbinfo.getMaxSelectCount()` 로 제한**.
3. `ConnectionFactory.getInstance().getConnection(vconnid)` → `autoCommit=false`.
4. SQL 별 `SQLUtils.sqlExecute(...)` 실행, 시작/종료/지연시간 기록, `SqlStatisticsEntity` 누적.
5. 결과가 GRID 타입이면 이후 SQL 중단(첫 SELECT 결과만 그리드 표시).
6. 성공 시 `commit`, 예외 시 `rollback`; 통계 `commonLogService.sqlLogInsert`.

취소(D07): `SQLServiceImpl.requestCancel(requestUid)` → `SqlExecuteManager.getInstance().cancelStatementInfo(uid)` (요청 UID 단위 Statement cancel).

Export(D09): `dataExport` 는 `SelectExecutorHandler` 콜백 기반으로 행 단위 처리(스트리밍) — 대량 조회 메모리 이슈 대응 구조가 이미 있다.

> 주의: 실행 단위 트랜잭션은 요청마다 새 Connection 으로 commit/rollback 하는 구조다. 사용자 주도 수동 commit/rollback(세션 유지 트랜잭션) 기능이 있는지는 추가 확인 필요.

## 3. 연결 관리

- `ConnectionFactory` + `connection.pool.ConnectionHIKARI` / `ConnectionDBCP2` (`PoolType` 선택).
- JDBC 드라이버는 DB 에 등록된 jar(`VTDBTYPE_DRIVER_FILE`)를 동적 ClassLoader 로 로드(최근 커밋 `ConnectionInfoManager classloader 문제 수정`).
- DB 벤더 확장: `com.varsql.db.ext.*` 10종 + MyBatis 메타 XML. **이 부분은 변경하지 않는다.**

## 4. 보안

- `SecurityConfigurer extends WebSecurityConfigurerAdapter` (Boot 3 에서 제거됨 → `SecurityFilterChain` 빈 방식으로 재작성 필요).
- Form Login `/login`, Remember-Me(PersistentTokenRepository, `VTUSER_REMEMBERME`), Cookie CSRF(HttpOnly, 커스텀 이름), 정적 리소스·일부 요청 CSRF 예외.
- WebSocket 보안: `WebSocketSecurityConfig` (spring-security-messaging, Boot 3 에서 `AbstractSecurityWebSocketMessageBrokerConfigurer` 제거 → `@EnableWebSocketSecurity` 로 재작성).
- React SPA 전환 시: JSON 로그인 엔드포인트, 401/403 JSON 응답, CSRF 토큰을 헤더로 전달(HttpOnly 쿠키는 JS 에서 읽을 수 없으므로 토큰 전달 방식 변경 필요).

## 5. 데이터 접근

- 애플리케이션 메타 DB: JPA(Hibernate) + QueryDSL + Envers(`ZAUD_REV`), 일부 MyBatis.
- 대상 DB 조회: varsql-core MyBatis `SQLManager` + JDBC.
- 스키마 버전: varsql-core `changeset` 이 `VTDATABASE_CHANGELOG` 기준으로 `varsql_0~3.xml` 적용(06 문서).

## 6. Spring Boot 3.5 / Jakarta 전환 위험 요소

| 항목 | 내용 |
| --- | --- |
| `WebSecurityConfigurerAdapter` | 제거됨 → SecurityFilterChain |
| `spring-security-taglibs`, Tiles, JSP | Tiles 3 는 Jakarta 미지원 → JSP 화면 병행 유지 불가. React 전환과 동시에 제거하거나 JSP 전용 기간에는 Boot 2 브랜치 유지 필요 |
| QueryDSL 5.0.0 | `querydsl-jpa:5.x:jakarta` classifier 로 변경 |
| `hibernate-jpa-2.1-api` annotation processor | 제거, `jakarta.persistence-api` 사용 |
| MyBatis 3.5.5 / mybatis-spring 2.0.5 | mybatis-spring 3.x 필요 |
| HikariCP 3.4.1 | Boot 관리 버전(5.x)으로 상향 |
| Hibernate 5 → 6 | ID generator(`model.id.generator`), `@Type`, 방언, HQL 변경 점검 |
| `vartech-common-1.2.18.jar` | `CommUtils`, `HttpUtils` 가 `javax.servlet` 참조 → Jakarta 빌드 필요 |
| `varsql-token-converter` | 소스 `F:\02.varsql\03.source\varsql-token-converter` 존재, javax 사용 여부 확인 필요 |
| logback 1.2.13 직접 지정 | Boot 3 의 logback 1.5 와 충돌 → 버전 지정 제거 |
| `javax.mail` | `jakarta.mail` |
| xstream 1.4.11, guava 18, reflections 0.9.9, commons-fileupload 1.5 | 보안·호환성 상향 검토(fileupload 는 Servlet 6 미지원 → Spring Multipart 로 대체) |
| Spring Batch 4 → 5 | 메타 테이블/설정 변경. 실제 Batch 사용 범위 확인 필요 |
