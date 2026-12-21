# 06. 데이터베이스 분석 (애플리케이션 메타 DB)

## 1. 구성

- 기본 DB: H2 2.1.214 (설정 `varsql-core/src/main/resources/config/db.xml`, `varsql.properties`).
- 스키마 관리: 자체 changeset (`com.varsql.core.changeset`), 이력 테이블 `VTDATABASE_CHANGELOG`.
- 스크립트: `varsql-core/src/main/resources/config/db/changeset/h2/varsql_0.xml ~ varsql_3.xml`
  - `varsql_0`: CREATE 1 (`VTDATABASE_CHANGELOG`)
  - `varsql_1`: CREATE 48, ALTER 14 (기본 스키마 + Quartz)
  - `varsql_2`: DDL 없음(데이터/기타 — 내용 추가 확인 필요)
  - `varsql_3`: CREATE 3, ALTER 2 (`VTTASK`, `VTTASK_SQL`, `VTTASK_TRANSFER`)
- 초기 데이터: `varsql-web/src/main/resources/data.sql`.

## 2. 테이블

| 분류 | 테이블 |
| --- | --- |
| 시스템 | `VTDATABASE_CHANGELOG`, `VTSEQUENCE`, `ZAUD_REV`(Envers) |
| 사용자/권한 | `VTUSER`, `VTUSER_REMEMBERME`, `VTUSER_LOG_HIST`, `VTEMAIL_TOKEN`, `VTMENU_MENUBYROLE`, `VTMENU_ROLE`, `VTMENU_USERBYROLE` |
| DB 접속 | `VTCONNECTION`, `VTDATABASE_CONN_HIST`, `VTDATABASE_CONN_TAB`, `VTDATABASE_MANAGER`, `VTDATABASE_BLOCK_USER` |
| DB 그룹 | `VTDATABASE_GROUP`, `VTDATABASE_GROUP_DB`, `VTDATABASE_GROUP_USER` |
| 드라이버 | `VTDBTYPE`, `VTDBTYPE_DRIVER_TYPE`, `VTDBTYPE_DRIVER_PROVIDER`, `VTDBTYPE_DRIVER_FILE` |
| SQL | `VTSQL_STATISTICS`, `VTSQL_HISTORY`, `VTSQL_SQLFILE`, `VTSQL_SQLFILE_TAB`, `VTSQL_EXCEPTIONLOG` |
| 사용자 설정 | `VTPREFERENCES` (DB 화면 설정, **Golden Layout `layoutConfig` JSON 저장 위치**) |
| 협업 | `VTNOTE`, `VTNOTE_USER`, `VTQNA`, `VTBOARD`, `VTBOARD_COMMENT`, `VTBOARD_FILE`, `VTGLOSSARY`, `VTFILE` |
| 배치/스케줄 | `VTEXECUTION_HISTORY`, `VTEXECUTION_HISTORY_LOG`, `VTQTZ_*`(Quartz 11개), `VTTASK`, `VTTASK_SQL`, `VTTASK_TRANSFER` |

JPA Entity 는 `varsql-web/.../model/entity/**` 에 위 테이블과 1:1 로 매핑되어 있다(`_TB_NAME` 상수).

## 3. 전환 시 DB 변경 정책

- 기본 원칙: **스키마 변경 없음**.
- 예상 변경 후보와 처리:
  1. **레이아웃 JSON 형식**: `VTPREFERENCES` 의 `layoutConfig` 값이 Golden Layout `toConfig()` 형식이다. 스키마 변경 없이, varsql-layout 이 로드 시 버전 필드 유무로 판별하여 변환한다(기존 값 보존, 저장 시 신규 형식에 `version` 포함). 롤백 시 기존 화면은 신규 형식을 파싱하지 못하므로 기본 레이아웃으로 폴백된다(기존 코드에 try/catch 폴백 존재).
  2. **Spring Batch 5 / Quartz**: Batch 메타 테이블을 사용 중이라면 Batch 5 스키마 변경 필요(사용 여부 추가 확인). Quartz 테이블 구조는 2.3.x 와 동일하여 변경 불필요 예상.
  3. **Hibernate 6 ID 생성**: `VTSEQUENCE` 기반 커스텀 generator 동작 검증 필요(스키마 변경은 불필요 목표).
- 모든 변경은 changeset `varsql_4.xml` 이후로 추가하고, 변경 사유·기존/변경 구조·마이그레이션·롤백을 이 문서에 기록한다.
