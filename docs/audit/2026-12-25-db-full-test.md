# DB 별 전수 점검 보고서 (2026-12-25)

VarSQL 2.1.1 (미커밋 작업본) 을 7 종 DB 각각을 내부 DB(메타 DB)로 설치한 서버에서 점검한 결과다.
비밀번호 등 인증 정보는 적지 않는다(`F:\97.dockers\<db>\.env`, `backend/build/dev-varsql-setup-*-home-state.json`).

## 1. 점검 환경

| 내부 DB | 버전(docker) | JDBC 드라이버 | 설치 경로(`backend/build/`) |
| --- | --- | --- | --- |
| H2 | 내장 | 내장 | `dev-varsql-setup-pw-home` |
| Oracle | Database Free 23 | ojdbc11 23.26 | `dev-varsql-setup-ora2-home` |
| PostgreSQL | 17 | postgresql 42.2.12 | `dev-varsql-setup-pg-home` |
| MySQL | 8.4 | mysql-connector-java 8.0.18 | `dev-varsql-setup-mysql-home` |
| MariaDB | 11.4 | mariadb-java-client 2.5.3 | `dev-varsql-setup-mariadb-home` |
| SQL Server | 2022 | mssql-jdbc 6.4.0 | `dev-varsql-setup-mssql-home` |
| CUBRID | 11.3 | CUBRID JDBC 10.1.3 | `dev-varsql-setup-cubrid-home` |

각 서버에 접속 DB 7 종(예제 H2 `testdb`, `oracle-test`, `pg-test`, `mysql-test`, `mariadb-test`, `mssql-test`, `cubrid-test`)을
관리자 화면과 같은 API(JDBC 제공자 등록 → 연결 확인 → 저장)로 등록했다. 서버는 한 번에 하나만 띄웠다(포트 12348).

## 2. 점검 방법

1. **사용자 화면(SQL 작업)** — 접속 DB 마다
   - 객체 유형별 목록 → 모든 객체의 메타 정보와 DDL 조회(실패 · 빈 값 확인)
   - 테스트 객체(`ZT_CUSTOMER`, `ZT_ORDERS`, 뷰, 인덱스, 함수, 프로시저, 트리거, 시퀀스)가 목록에 나오는지
   - 조회(한글, NULL, 0, 큰 수), 등록 → 조회 → 수정 → 조회 → 삭제 → 건수, 뷰 조회, 여러 문장 실행, 없는 테이블 오류
   - 실제 화면: DB 선택 → 객체 목록 → 테이블 클릭(메타) → 편집기에 SQL 입력 → Ctrl+Enter 실행 → 결과 확인
2. **매니저 · 관리자 화면** — Playwright 화면 입력 테스트(`frontend/tests/e2e`, 26 건: 입력 → 저장 → 조회 → 수정 → 삭제)
3. 서버 로그의 ERROR 확인

## 3. 결과

| 서버(내부 DB) | 기동 | 접속 7 종 등록 | 사용자 화면(7 접속) | 매니저 · 관리자(26 건) |
| --- | --- | --- | --- | --- |
| H2 | 정상 | 성공 | 통과 (아래 공통 2 건 제외) | 21 통과 / 5 실패(전제 조건) |
| Oracle | 정상 | 성공 | 통과 (〃) | 21 / 5 |
| PostgreSQL | 정상 | 성공 | 통과 (〃) | 21 / 5 |
| MySQL | 정상 | 성공 | 통과 (〃) | 21 / 5 |
| MariaDB | 정상 | 성공 | 통과 (〃) | 21 / 5 |
| SQL Server | 정상 | 성공 | 통과 (〃) | 21 / 5 |
| CUBRID | 정상 | 성공 | 통과 (〃) | 20 / 6 → 테스트 수정 뒤 해당 1 건 3 회 통과 |

- 사용자 화면에서 모든 서버에 공통으로 남은 2 건: **CUBRID 트리거 DDL 이 빈 값**, **MariaDB 객체 메뉴에 Sequence 없음**(4 절. Sequence 메뉴는 이후 추가했다).
- 매니저 화면의 5 건은 테스트 자료가 맞지 않아 실패한 것이라 **미검증**이다(5 절).
- 서버 로그 ERROR 는 의도한 오류(없는 테이블 조회, 없는 객체 drop, 잘못된 접속 정보 저장 테스트)와 CUBRID 트리거 DDL 뿐이었다.

## 4. CUBRID 에서 나온 문제

### 고친 것 (설치 → 재기동 → 화면까지 확인)

| # | 증상 | 원인 | 조치 |
| --- | --- | --- | --- |
| 1 | 설치 화면의 연결 확인 실패 `UnsupportedOperationException` | CUBRID 드라이버가 `setNetworkTimeout` 을 지원하지 않음 | `JdbcUtils.setNetworkTimeout` 이 지원하지 않는 드라이버를 건너뛴다 |
| 2 | 설치 실패 `Set NOT NULL on blob typed column is not allowed` | `changeset/cubrid/varsql_1.xml` 의 `CALENDAR BLOB NOT NULL` | `BLOB` 으로 변경 |
| 3 | 설치 실패 뒤 다시 설치하면 서버가 뜨지 않음(`db.xml password decrypt error`) | 설정 파일 쓰기 스트림을 닫지 않아 Windows 에서 실패 정리(삭제)가 안 됨 → 옛 `db.xml` 과 새 암호화 키 불일치. **모든 DB 공통** | `AppSetupService` 의 파일 쓰기 3 곳을 try-with-resources 로 |
| 4 | 재기동 실패 `Unable to detect database type` | Spring Batch 자동 구성이 CUBRID 를 모름(VarSQL 은 `BatchStatus` 값만 사용) | `BatchAutoConfiguration` 제외 |
| 5 | 재기동 실패 `NoClassDefFoundError: com/mchange/v2/c3p0/C3P0ProxyConnection` | Quartz 의 `CUBRIDDelegate` 가 c3p0 · CUBRID 드라이버 클래스를 직접 사용 | 표준 JDBC 만 쓰는 `CubridJdbcDelegate` 추가, 설치 설정이 이것을 쓴다 |
| 6 | 백업 파일 삭제 job 등록 실패 `Cannot coerce host var to type bit` | Quartz 테이블의 `BIT(1)` 칼럼에 boolean 값을 넣을 수 없음 | 칼럼을 `SMALLINT` 로, delegate 가 1 / 0 으로 읽고 쓴다 |

처음 보인 `Unknown class "varsql.vtdatabase_changelog"` 는 2 번 때문에 설치가 되돌려진 뒤의 2 차 오류였다(스키마 이름 문제 아님).

### 고치지 못한 것

- **트리거 DDL 이 빈 값** — CUBRID 11.2 이상에서 일반 계정은 시스템 테이블 `db_trigger` 를 조회할 수 없다(`SELECT is not authorized on db_trigger`).
  일반 계정이 볼 수 있는 `db_trig` 뷰에는 이벤트 · 조건 · 실행문이 없어 DDL 을 만들 수 없다. 트리거 목록과 정보는 `db_trig` 로 나온다.
  DBA 계정으로 접속했을 때 DDL 이 나오는지는 **미검증**(쿼리의 `t.target_class.class_name` 도 11.3 에서 오류가 났다).
- **Function / Procedure 는 미검증** — CUBRID 의 함수 · 프로시저는 Java 저장 프로시저라 테스트 객체를 만들지 않았다(목록 0 건으로만 확인).
- CUBRID 11.1 이하(`cubridMapper-11.1.0.xml`)는 실제 DB 가 없어 **미검증**.

## 5. 전 DB 공통으로 찾아 고친 것

| # | 증상 | 영향 DB | 조치 |
| --- | --- | --- | --- |
| 1 | DECIMAL / NUMERIC 칼럼의 NULL 이 0 으로 표시 | H2 · MySQL · MariaDB · SQL Server 의 DECIMAL, Oracle 은 NUMBER 전체 | `DefaultDataType.DECIMAL` 이 `null` 을 돌려준다 |
| 2 | 큰 수의 끝자리가 바뀜(9007199254740993 → …992) | PostgreSQL 을 뺀 전부 | 화면용 값이 2^53 - 1 을 넘는 정수 / 15 자리 넘는 소수면 문자열로 보낸다(내보내기는 숫자 그대로) |
| 3 | 정수 · 실수 결과가 문자열로 처리 | PostgreSQL | `int2 / int4 / int8 / float4 / float8` 이름을 표준 숫자형으로 해석 |
| 4 | 인덱스 · 트리거 메타 조회가 SQL 문법 오류(`and and (`), 뷰 · 테이블 이름 조건이 없는 칼럼 사용 — 화면에는 빈 값으로만 보였다 | MySQL · MariaDB | 매퍼 수정, 재발 방지 테스트 `DbMapperSyntaxTest`(전 DB 매퍼 대상) |
| 5 | AI 프롬프트 관리 테스트가 느린 서버에서 실패 | 테스트 코드 | 복사 알림을 먼저 확인하도록 수정(제품 문제 아님) |

## 6. 남은 것 · 미검증

- **MariaDB Sequence 메뉴 없음** — 10.3 이상의 시퀀스가 객체 목록에 나오지 않았다. → 이후 추가했다(목록 · 정보 · DDL, MariaDB 11.4 에서 확인. 10.3 미만과 11.5 이상은 미검증).
- **매니저 화면 5 건 미검증** — 실행 중인 SQL 취소 2 건(일반 사용자 계정 필요), Task Job · 데이터 Mig Task · DB 비교(두 번째 접속이 H2 `PUBLIC` 스키마라는 전제). 이 서버들의 계정 · 접속 구성과 맞지 않아 실패했다.
- 작업 화면의 전체 메뉴 점검(내보내기, 유틸리티, 컨텍스트 메뉴 등)은 SQL Server 접속에서만 했다(2026-12-24). 다른 DB 는 위 2 절의 범위만 확인했다.
- H2 `DOUBLE PRECISION`, Oracle `BINARY_DOUBLE` 결과가 문자열 형으로 온다(값은 맞음, 손대지 않음).
- MySQL 접속 주의: mysql-connector-java 8.0.18 은 서버 시간대가 `KST` 면 `serverTimezone=Asia/Seoul` 이 필요하다. 테스트 DB 에서 함수 · 트리거를 만들려고 `log_bin_trust_function_creators = 1` 을 켰다(재시작하면 풀린다).
- 테스트 객체 `ZT_*` 는 각 테스트 DB 에 남겨 두었다.
