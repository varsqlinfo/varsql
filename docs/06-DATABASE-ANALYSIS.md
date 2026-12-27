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

## 4. 기본 데이터 적재 (config/db/data/table)

- 위치: `varsql-core/src/main/resources/config/db/data/table/*.json`. 파일 하나가 테이블 하나이고, 파일 이름은 테이블 이름과 같게 둔다(`VTAI_PROVIDER.json`, `VTAI_MODEL.json`).
- 형식: 테이블 데이터 내보내기 JSON(`metadata.exportInfo.tableName`, `columns[name, alias, typeCode]`, `items[{alias: 값}]`). 날짜 컬럼의 숫자 값은 epoch 밀리초다.
- 시점: 설치와 서버 시작 때 changeset 을 적용한 뒤 `DatabaseChangeExecutor` 가 `TableDataLoader` 로 넣는다. 테스트 DB 처럼 다른 changeset 경로를 쓰는 실행기는 넣지 않는다.
- 한 번만: 넣은 파일은 `VTDATABASE_CHANGELOG` 에 `TYPE = 'data'` 로 남긴다. 이력이 있는 파일은 다시 넣지 않으므로 관리자가 지운 행이 재시작 때 되살아나지 않는다. 데이터를 더 넣으려면 새 이름의 파일을 추가한다.
- 기존 데이터 보호: 기본 키가 같은 행이 있으면 그 행은 건너뛰고 바꾸지 않는다.
- 실패: 파일 하나가 실패하면(예: unique 제약) 그 파일만 되돌리고 로그를 남긴다. 서버 시작은 막지 않고 다음 시작 때 다시 시도한다.
- 현재 데이터: AI Provider 8건, AI 모델 21건(API Key 는 비어 있다), DB 종류 `VTDBTYPE.json` 17건, 드라이버 종류 `VTDBTYPE_DRIVER_TYPE.json` 19건.
- DB 종류 / 드라이버 종류(2026-12-26): changeset `varsql_2` 의 insert 문을 빼고 이 JSON 으로 옮겼다(작업 중에 만들었던 `varsql_8`, `varsql_9` 는 내용을 JSON 에 합치고 지웠다). 새 DB 종류나 드라이버를 추가할 때는 changeset 8벌을 고치지 않고 이 두 파일에 행을 추가한다(기본 키가 없는 행만 들어간다). 다만 이미 이력이 남은 파일은 다시 읽지 않으므로, 배포한 뒤에 행을 더 넣으려면 새 이름의 파일(예: `VTDBTYPE_2.json`, `tableName` 은 그대로)을 추가한다. 기존 행의 값을 바꾸는 것은 JSON 으로 되지 않으므로 새 changeset 의 update 로 한다.
- 설치 선택(`useAiData = N`)으로 건너뛰는 것은 `VTAI_` 로 시작하는 파일뿐이다. DB 종류 / 드라이버 종류는 항상 넣는다.

## 5. AI SQL 대화 이력 (varsql_5.xml)

- 사유: 사용자 SQL 화면의 AI SQL 도우미 대화를 서버에 남겨 다시 열었을 때 이어서 볼 수 있게 한다.
- 기존 구조: 없음(새 테이블). 기존 테이블은 바꾸지 않는다.
- 변경 구조: `VTAI_CHAT_MESSAGE`
  - `MESSAGE_ID VARCHAR(36)` PK, `VIEWID`(사용자), `VCONNID`(접속 DB), `ROLE`(USER / ASSISTANT), `KIND`(generate / refine / fix), `CONTENT CLOB`(JSON), `MODEL_ID`, `STATUS`(PENDING / COMPLETED / FAILED), `TOKEN_COUNT`, `REG_DT`
  - 인덱스 `IX_VTAI_CHAT_MESSAGE_01 (VIEWID, VCONNID, REG_DT, MESSAGE_ID)`
  - 대화방은 사용자 + 접속 DB 하나다. `REG_DT` 는 밀리초 단위이고 한 서버 안에서 항상 증가하게 넣는다(대화 순서와 쪽 나누기 기준).
- 마이그레이션: 서버 시작 때 changeset 이 자동으로 만든다. 옮길 기존 데이터는 없다.
- 롤백: `DROP TABLE VTAI_CHAT_MESSAGE` 후 `VTDATABASE_CHANGELOG` 에서 `varsql_5.xml` 행 삭제. 다른 테이블에 영향이 없다.
- 저장하는 내용: 질문, AI 가 만든 SQL 과 설명. API Key 와 테이블 데이터는 저장하지 않는다.
