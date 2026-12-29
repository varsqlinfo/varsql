# 09. REST API 목록 (브랜치 `migration/boot3`)

React 화면이 쓰는 API 목록이다. 컨트롤러 코드의 매핑에서 뽑았다 (2026-12-19 기준). 전환 기준과 공통 규칙은 [08 문서 2.10](08-BOOT3-MIGRATION-LOG.md) 을 본다.

## 공통 규칙
- 응답은 모두 `{header, body}` (`ResponseResult`). 성공 `header.resultCode` 200, 단건 `body.item`, 목록 `body.list` + `body.pagination`.
- 요청 값은 query / form 파라미터(기존 DTO 바인딩). 설치(`/api/setup/install`)만 JSON body. 파일 업로드는 multipart POST.
- 목록 검색 파라미터: `page`, `pageSize`, `searchValue` (`HttpUtils.getSearchParameter`).
- 상태 변경 요청(POST/PUT/PATCH/DELETE)은 CSRF 헤더 `varsql_ct`(쿠키 `varsql_ct` 값)가 필요하다. `/api/**` 의 GET 은 CSRF 를 검사하지 않는다(첫 요청에서 쿠키를 받는다).
- 설치 전(설치 모드)에는 설치 API 외의 ajax 요청이 `header.resultCode` 412, `messageCode` `app.setup.required` 로 응답한다(HTTP 200). 화면은 이 응답을 받으면 `/app/setup` 으로 이동한다.
- 권한: `/api/admin/**` ADMIN, `/api/manager/**` ADMIN·MANAGER, `/api/user/**`·`/api/databases/**` ADMIN·MANAGER·USER, `/api/guest/**` GUEST, `/api/join/**`·`/api/auth/password/**` 로그인 전 사용자, 그 밖의 `/api/**` 로그인 사용자.
- `/api/databases/{conuid}/**` 는 `DatabaseAuthInterceptor` 가 로그인 사용자의 DB 인지 검사한다. 경로와 다른 `conuid` 파라미터는 거부한다.
- 인증 / 로그아웃은 Spring Security 경로를 그대로 쓴다: `POST /login_check`, `GET /logout` (헤더 `X-Requested-With: XMLHttpRequest` 이면 JSON).

## SQL 작업 공간 (/api/databases/{conuid})

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| DELETE | `/api/databases/{conuid}/board/articles/{articleId}` | BoardController |
| DELETE | `/api/databases/{conuid}/board/articles/{articleId}/comments/{commentId}` | BoardController |
| GET | `/api/databases/{conuid}/board/articles` | BoardController |
| GET | `/api/databases/{conuid}/board/articles/{articleId}` | BoardController |
| GET | `/api/databases/{conuid}/board/articles/{articleId}/comments` | BoardController |
| GET | `/api/databases/{conuid}/board/articles/{articleId}/contents` | BoardController |
| GET | `/api/databases/{conuid}/board/articles/{articleId}/files/{fileId}` | BoardController |
| POST | `/api/databases/{conuid}/board/articles` | BoardController |
| POST | `/api/databases/{conuid}/board/articles/{articleId}` | BoardController |
| POST | `/api/databases/{conuid}/board/articles/{articleId}/comments` | BoardController |
| GET | `/api/databases/{conuid}` | DatabaseController |
| GET | `/api/databases/{conuid}/info` | DatabaseController |
| GET | `/api/databases/{conuid}/objects` | DatabaseController |
| GET | `/api/databases/{conuid}/objects/ddl` | DatabaseController |
| GET | `/api/databases/{conuid}/objects/metadata` | DatabaseController |
| GET | `/api/databases/{conuid}/service-menu` | DatabaseController |
| POST | `/api/databases/{conuid}/requests/cancel` | DatabaseController (자기가 실행한 요청만 취소한다) |
| PUT | `/api/databases/{conuid}/tab` | DatabaseController |
| GET | `/api/databases/{conuid}/preferences/{prefKey:.+}` | DatabasePreferencesController |
| PUT | `/api/databases/{conuid}/preferences/{prefKey:.+}` | DatabasePreferencesController |
| GET | `/api/databases/{conuid}/preferences/code-templates/user` | DatabasePreferencesController |
| PUT | `/api/databases/{conuid}/preferences/code-templates/user` | DatabasePreferencesController |
| POST | `/api/databases/{conuid}/utils/gen/convert-table-ddl` | DatabaseSourceGenerateController |
| POST | `/api/databases/{conuid}/utils/gen/create-table-ddl` | DatabaseSourceGenerateController |
| GET | `/api/databases/{conuid}/utils/multi-db-sql-execute` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/utils/sql-template` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/utils/table-column-search` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/utils/erd` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/utils/erd/relations` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/erd` | ErdController — 저장한 ERD(VTERD). 없으면 `item` 이 null |
| POST | `/api/databases/{conuid}/erd` | ErdController — ERD 저장(`erdVal` JSON 객체, `version` 읽어 간 버전). 이전 값은 VTERD_HISTORY 로. 버전이 다르면 409(`body.item.version` = 지금 버전), JSON 객체가 아니면 422(`erdVal`) |
| GET | `/api/databases/{conuid}/erd/histories` | ErdController — 이력 목록(최근 버전부터, 페이지, `erdVal` 제외) |
| GET | `/api/databases/{conuid}/erd/histories/{histSeq}` | ErdController — 이력 하나(`erdVal` 포함). 그 DB 의 이력이 아니면 404 |
| GET | `/api/databases/{conuid}/utils/table-ddl-convert` | DatabaseUtilsController |
| GET | `/api/databases/{conuid}/export/ddl` | ExportController |
| GET | `/api/databases/{conuid}/export/ddl/objects` | ExportController |
| GET | `/api/databases/{conuid}/export/spec` | ExportController |
| GET | `/api/databases/{conuid}/export/spec/tables` | ExportController |
| GET | `/api/databases/{conuid}/export/table-data` | ExportController |
| POST | `/api/databases/{conuid}/export/ddl/download` | ExportController |
| POST | `/api/databases/{conuid}/export/spec/download` | ExportController |
| POST | `/api/databases/{conuid}/export/table-data/download` | ExportController |
| POST | `/api/databases/{conuid}/files/import` | FileImportExportController |
| POST | `/api/databases/{conuid}/files/upload` | FileImportExportController |
| GET | `/api/databases/{conuid}/plugins/glossary` | PluginController |
| GET | `/api/databases/{conuid}/plugins/history` | PluginController |
| POST | `/api/databases/{conuid}/sql/cancel` | SQLController (`requid$$`. 자기가 실행한 것만 취소한다. 다른 사용자의 실행과 `all` 은 무시 — 전체 취소는 매니저의 `/api/manager/stats/executing/cancel`) |
| POST | `/api/databases/{conuid}/sql/execute` | SQLController (`offset` 을 보내면 결과에서 그만큼 건너뛴 다음 행부터 `limit` 만큼 읽는다 — 데이터 수정의 이어 읽기. 없거나 음수면 0. `async=true` + `requid$$` 를 보내면 실행과 결과 받기를 나눈다: 1.5초 안에 끝나면 결과를 그대로, 아니면 `body.item = { jobStatus: "running", requid, elapsed }` 를 돌려주고 화면은 `/sql/execute/result` 로 결과를 물어본다. 화면이 60초 동안 묻지 않으면(새로 고침 · 브라우저 종료 · 연결 끊김) 서버가 그 실행을 취소한다 — `SqlExecuteJobManager`, 설정 `varsql.sql.execute.first-wait-millis` / `poll-wait-millis` / `abandon-millis` / `watch-interval-millis`) |
| POST | `/api/databases/{conuid}/sql/execute/result` | SQLController (`requid$$`. async 실행의 결과. 최대 3초 기다렸다가 실행 중이면 `jobStatus: "running"`, 끝났으면 `/sql/execute` 와 같은 결과. 실행한 사용자만 받을 수 있고, 없는 요청 · 남의 요청은 resultCode 10003) |
| POST | `/api/databases/{conuid}/sql/export` | SQLController |
| POST | `/api/databases/{conuid}/sql/explain` | SQLController (실행계획. sql, sqlParam, analyze. body.list = 문장별 { sql, dbType, analyze, nodes 트리, columns + rows 표, text 글 }. 지원 여부는 workspace 의 executionPlan.supported / analyze) |
| GET | `/api/databases/{conuid}/data-edit/info` | TableDataEditController (테이블 데이터 수정 정보. objectName, schema. body.item = { keyType : ROWID / PK / ALL, keyColumns, columns[name, typeCode, typeName, editable, primaryKey, required(행 추가 때 필수 : NOT NULL 이고 기본값 / 자동 증가가 없다)], selectSql, rowIdColumn, editable, message : NO_KEY_COLUMN / NOT_SUPPORTED }. 화면은 selectSql 을 `/sql/execute` 로 실행해 행을 읽는다) |
| POST | `/api/databases/{conuid}/data-edit/apply` | TableDataEditController (바꾼 행 반영 : 수정 / 추가 / 삭제. objectName, schema, rows = JSON `[{ action : UPDATE(기본) / INSERT / DELETE, rowId, original:{컬럼:값}, values:{컬럼:새 값} }]`, 한 번에 500 행까지, 주어진 순서대로 처리. INSERT 의 values 에 없는 컬럼은 DB 의 기본값, DELETE 는 UPDATE 와 같은 방법으로 행을 찾는다. 한 트랜잭션으로 처리해 모든 행이 한 건씩 반영된 뒤에만 commit 하고, 하나라도 실패하면 전체 rollback. 한 행이 정확히 1 건에 반영되지 않으면 오류 + body.item = { reason : NOT_SINGLE_ROW, rowIndex, affected }. 성공 : body.item = { updated, inserted, deleted }) |
| POST | `/api/databases/{conuid}/sql/format` | SQLController |
| POST | `/api/databases/{conuid}/sql/grid-download` | SQLController |
| DELETE | `/api/databases/{conuid}/sql-files/{sqlId}` | SQLFileController |
| GET | `/api/databases/{conuid}/sql-files` | SQLFileController |
| GET | `/api/databases/{conuid}/sql-files/tabs` | SQLFileController |
| GET | `/api/databases/{conuid}/sql-files/{sqlId}` | SQLFileController |
| POST | `/api/databases/{conuid}/sql-files` | SQLFileController |
| POST | `/api/databases/{conuid}/sql-files/save-all` | SQLFileController |

### 테이블 데이터 수정의 DB 별 설정

- 행을 찾는 순서 : DB 의 행 식별자(Oracle / Tibero ROWID, PostgreSQL ctid, H2 _ROWID_) → primary key → 비교할 수 있는 모든 컬럼(LOB, 바이너리, 실수 제외).
- DB 별 처리기는 `com.varsql.db.ext.<db>.<Db>DataEditor`(AbstractTableDataEditor 상속)이고 `@MetaBeanConfig(tableDataEditorBean = ...)` 로 등록한다. 등록하지 않은 DB 는 `TableDataEditorOther`(기본 설정).
- 설정은 처리기의 생성자에서 등록한다 : `setConfig(TableDataEditConfig.builder()...build())`. 등록하지 않으면 기본값(행 식별자 없음, 드라이버가 알려주는 이름 감싸기, 스키마로 primary key 조회).
- 버전별 설정 : `setConfig(DBVersionInfo.builder(major, minor, patch).build(), 설정)` — 접속한 DB 의 버전이 그 버전 **이하**이면 그 설정, 아니면 기본(최신) 설정. 버전은 접속한 DB 가 JDBC 로 알려주는 major / minor 로 비교한다(patch 는 보지 않는다. 접속 정보에 등록한 버전이 아니다).
- 설정 값 : `supported`, `rowIdSelect`({alias}), `rowIdWhere`(? 하나), `rowIdBind`(STRING / LONG), `identifierQuote`(QUOTE_AUTO / 글자 / QUOTE_NONE), `primaryKeyLookup`(SCHEMA / CATALOG / NONE), `selectSql`({rowId} {alias} {table}), `updateSql`({table} {set} {where}), `insertSql`({table} {columns} {values}), `deleteSql`({table} {where}).
- 설정으로 표현할 수 없는 동작은 처리기에서 메서드(isComparable, isEditableType, bindValue, resolveConfig ...)를 재정의하거나 `TableDataEditor` 를 직접 구현한다.
- DB2 / Derby / HSQLDB 는 전용 클래스(`com.varsql.db.ext.{db2,derby,hsqldb}` 의 DBMeta, DDLScript, DataTypeFactory, DataEditor)를 갖는다. 테이블 / 뷰는 JDBC 표준 메타로, 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스는 시스템 카탈로그 조회(`db/ext/{db2,derby,hsqldb}Mapper.xml`, 공통 구현 `MapperObjectDBMeta` / `MapperObjectDDLScript`)로 읽는다. DDL 은 공통 템플릿(other.xml — 테이블 DDL 에 primary key 포함)이다. DB2 12.1, Derby 10.17, HSQLDB 2.7.4 (도커)에서 객체 목록 · 정보 · DDL · 데이터 수정을 확인했다(2026-12-26). Derby 의 함수 / 프로시저는 카탈로그에 인자 표가 없어 인자가 DDL 에만 나온다. DB 종류 derby, hsqldb 는 기본 데이터 `config/db/data/table/VTDBTYPE.json` 이 추가한다.
- SQLite / Firebird / ClickHouse / Altibase 도 같은 구조(`com.varsql.db.ext.{sqlite,firebird,clickhouse,altibase}`, `db/ext/{db}Mapper.xml`)로 추가했다(DB 종류와 드라이버 종류 등록은 기본 데이터 `config/db/data/table/VTDBTYPE.json`, `VTDBTYPE_DRIVER_TYPE.json`).
  - SQLite 3.55 : 테이블, 뷰, 인덱스, 트리거. DDL 은 `sqlite_master` 의 생성 문을 그대로 쓴다. 스키마가 없어 `main` 을 스키마로 쓴다. 드라이버는 `sqlite-jdbc` 와 `slf4j-api` jar 가 함께 필요하다.
  - Firebird 5.0 : 테이블, 뷰, 함수, 프로시저, 인덱스, 트리거, 시퀀스. 스키마가 없어 데이터 수정 SQL 에 스키마를 붙이지 않는다(`TableDataEditConfig.schemaQualified(false)`). 시퀀스의 현재 값은 카탈로그에 없어 시작 값을 보여 준다.
  - ClickHouse 26.8 : 테이블, 뷰. 드라이버가 `setAutoCommit(false)` 를 지원하지 않아 드라이버 속성 `jdbc_ignore_unsupported_values=true` 를 기본으로 준다. DB 별 기본 속성은 각 DB 의 DBMeta 가 `DBVersionInfo.defaultConnectionOptions`(커넥션 풀 · 메타 조회 · 연결 확인 공통) 와 `metaConnectionOptions`(메타 조회 전용, 예 : Oracle 의 `oracle.jdbc.useFetchSizeWithLongColumn`) 로 정하고, 접속 정보의 커넥션 옵션에 같은 키가 있으면 그 값이 우선한다(`ClickhouseDBMeta`, `OracleDBMeta`). 트랜잭션이 없어 데이터 수정은 지원하지 않는다. 드라이버는 `clickhouse-jdbc-*-all` 과 `slf4j-api` jar 가 함께 필요하다.
  - Altibase : 무료판 도커 이미지 `altibase/a_plus_edition`(A+ Edition 7.3.0.2.5, 라이선스 불필요)으로 확인했다(2026-12-26). 테이블 · 뷰 · 함수 · 프로시저 · 인덱스 · 트리거 · 시퀀스의 목록 / 정보 / DDL, 전 타입 입력 · 수정 · 삭제, 데이터 수정이 된다. 실행 계획은 지원하지 않는다. `altibase/altibase:7.3` / `8.1` 이미지는 라이선스 없이 기동되지 않는다.

### AI SQL 도우미 (/api/databases/{conuid}/ai)

| Method | URL | Controller |
|---|---|---|
| GET | `/api/databases/{conuid}/ai/models` | AiSqlController |
| POST | `/api/databases/{conuid}/ai/sql/generate` | AiSqlController |
| POST | `/api/databases/{conuid}/ai/sql/refine` | AiSqlController |
| POST | `/api/databases/{conuid}/ai/sql/fix` | AiSqlController |
| GET | `/api/databases/{conuid}/ai/messages` | AiSqlController |
| DELETE | `/api/databases/{conuid}/ai/messages` | AiSqlController |

- `models`: 지금 호출할 수 있는 SQL 용 모델(`{enabled, items[{value, label, providerCode, providerName, default}]}`). 사용 중이고 SQL 용으로 표시된 모델 가운데 Provider 가 사용 중이고 Base URL 과 API Key 가 있는 것만 나온다. API Key 는 내려가지 않는다.
- `generate` / `refine` / `fix` 파라미터(form): `requestId`(질문 메시지 ID), `schema`, `modelId`, `message`, `currentSql`, `selectedSql` + `selectionStart` + `selectionEnd`(선택 영역만 고칠 때), `selectedTables[]`, `baseMessageId`(이전 답을 고칠 때), `sql` + `errorMessage`(fix).
- 응답 `item`: `resultStatus`(SUCCESS / NEED_MORE_SCHEMA / NEED_CLARIFICATION / FAILED), `message`, `sql`, `selectionSql`, `tables`, `parameters`, `warnings`, `syntaxWarning`, `missingTables`, `question`, `failCode`, `messageId`, `userMessageId`, `modelName`, `regDt`, `elapsed`.
- 실패도 200 으로 내려가고 `failCode` 로 구분한다: INVALID, TOO_LONG, NOT_CONFIGURED, DUPLICATE, BUSY, ERROR, FORMAT, 그리고 Provider 오류(AUTH, RATE_LIMIT, SERVER, BAD_REQUEST, TIMEOUT, CONNECT, EMPTY). Provider 가 돌려준 원문과 API Key 는 응답에 넣지 않고 서버 로그에만 남긴다.
- `messages`: `limit`(기본 30), `cursor`(앞 쪽의 `nextCursor`) 로 오래된 쪽을 더 읽는다. DELETE 는 이 사용자 + 접속 DB 의 대화를 모두 지우고 지운 건수를 준다(처리 중인 요청이 있으면 -1).
- 외부로 나가는 것: 테이블 / 컬럼 이름과 설명, 사용자가 보낸 질문과 SQL, 실행 오류 메시지. 테이블의 데이터는 보내지 않는다.
- 한 대화방(사용자 + 접속 DB)에서 요청은 한 번에 하나만 처리한다. 만든 SQL 은 파서로 검사하고 통과하지 못하면 두 번까지 다시 만든다. 끝까지 통과하지 못하면 SQL 과 함께 `syntaxWarning` 을 준다.

## 사용자 (/api/user)

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| GET | `/api/user/batch-histories/{histSeq}` | DetailViewController |
| GET | `/api/user/connection-tabs` | UserMainController |
| GET | `/api/user/connections` | UserMainController |
| GET | `/api/user/users` | UserMainController |
| DELETE | `/api/user/notes` | UserNoteController |
| GET | `/api/user/notes` | UserNoteController |
| GET | `/api/user/notes/messages` | UserNoteController |
| GET | `/api/user/notes/{noteId}/replies` | UserNoteController |
| POST | `/api/user/notes` | UserNoteController |
| POST | `/api/user/notes/resend` | UserNoteController |
| PUT | `/api/user/notes/{noteId}/view` | UserNoteController |
| DELETE | `/api/user/qna/{qnaid}` | UserPreferencesController |
| GET | `/api/user/preferences/databases` | UserPreferencesController |
| GET | `/api/user/profile` | UserPreferencesController |
| GET | `/api/user/qna` | UserPreferencesController |
| POST | `/api/user/qna` | UserPreferencesController |
| PUT | `/api/user/password` | UserPreferencesController |
| PUT | `/api/user/profile` | UserPreferencesController (`uemail` 을 보내면 이메일도 바꾼다 — 형식이 틀리거나 비어 있으면 DATA_NOT_VALID, 다른 사용자가 쓰면 DUPLICATES + `body.item = "uemail"`. 보내지 않으면 그대로) |
| GET | `/api/user/profile/email-check` | UserPreferencesController (`uemail` — `body.item`: 같은 이메일을 쓰는 다른 사용자 수. 내 이메일은 세지 않는다) |
| PUT | `/api/user/qna/{qnaid}` | UserPreferencesController |
| DELETE | `/api/user/files` | UserPreferencesFileController |
| GET | `/api/user/files` | UserPreferencesFileController |
| GET | `/api/user/files/{fileId}` | UserPreferencesFileController |
| GET | `/api/user/files/{fileId}/zip-entry` | UserPreferencesFileController |
| DELETE | `/api/user/sql-files` | UserPreferencesSqlFileController |
| GET | `/api/user/sql-files` | UserPreferencesSqlFileController |
| GET | `/api/user/sql-files/{sqlId}` | UserPreferencesSqlFileController |

## guest (/api/guest)

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| DELETE | `/api/guest/qna/{qnaid}` | GuestController |
| GET | `/api/guest/qna` | GuestController |
| POST | `/api/guest/qna` | GuestController |
| PUT | `/api/guest/qna/{qnaid}` | GuestController |

## 매니저 (/api/manager)

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| DELETE | `/api/manager/boards/{boardCode}/articles/{articleId}` | BoardMgmtController |
| DELETE | `/api/manager/boards/{boardCode}/articles/{articleId}/comments/{commentId}` | BoardMgmtController |
| GET | `/api/manager/boards/{boardCode}/articles` | BoardMgmtController |
| GET | `/api/manager/boards/{boardCode}/articles/{articleId}` | BoardMgmtController |
| GET | `/api/manager/boards/{boardCode}/articles/{articleId}/comments` | BoardMgmtController |
| GET | `/api/manager/boards/{boardCode}/articles/{articleId}/contents` | BoardMgmtController |
| GET | `/api/manager/boards/{boardCode}/articles/{articleId}/files/{fileId}` | BoardMgmtController |
| POST | `/api/manager/boards/{boardCode}/articles` | BoardMgmtController |
| POST | `/api/manager/boards/{boardCode}/articles/{articleId}` | BoardMgmtController |
| POST | `/api/manager/boards/{boardCode}/articles/{articleId}/comments` | BoardMgmtController |
| GET | `/api/manager/ddl-backups` | DDLBackupMgmtController |
| GET | `/api/manager/ddl-backups/objects` | DDLBackupMgmtController |
| POST | `/api/manager/ddl-backups` | DDLBackupMgmtController |
| GET | `/api/manager/data-backups` | DataBackupMgmtController |
| GET | `/api/manager/data-backups/objects` | DataBackupMgmtController |
| GET | `/api/manager/data-backups/schemas` | DataBackupMgmtController |
| POST | `/api/manager/data-backups` | DataBackupMgmtController |
| GET | `/api/manager/diff/object-types` | DbDiffController |
| DELETE | `/api/manager/db-groups/{groupId}` | DbGroupController |
| GET | `/api/manager/db-groups` | DbGroupController |
| GET | `/api/manager/db-groups/{groupId}/databases` | DbGroupController |
| GET | `/api/manager/db-groups/{groupId}/users` | DbGroupController |
| POST | `/api/manager/db-groups` | DbGroupController |
| PUT | `/api/manager/db-groups/{groupId}` | DbGroupController |
| PUT | `/api/manager/db-groups/{groupId}/databases` | DbGroupController |
| PUT | `/api/manager/db-groups/{groupId}/users` | DbGroupController |
| DELETE | `/api/manager/glossary/{wordIdx}` | GlossaryController |
| GET | `/api/manager/glossary` | GlossaryController |
| GET | `/api/manager/glossary/template` | GlossaryController |
| POST | `/api/manager/glossary/upload` | GlossaryController |
| GET | `/api/manager/code-templates` | CodeTemplateMgmtController |
| PUT | `/api/manager/code-templates` | CodeTemplateMgmtController |
| POST | `/api/manager/code-templates/render` | CodeTemplateMgmtController |
| POST | `/api/manager/glossary` | GlossaryController |
| PUT | `/api/manager/glossary/{wordIdx}` | GlossaryController |
| GET | `/api/manager/common/database-options` | ManagerCommonController |
| GET | `/api/manager/common/databases` | ManagerCommonController |
| GET | `/api/manager/common/objects` | ManagerCommonController |
| GET | `/api/manager/common/objects/metadata` | ManagerCommonController |
| GET | `/api/manager/common/users` | ManagerCommonController |
| GET | `/api/manager/qna` | QnaController |
| PUT | `/api/manager/qna/{qnaid}/answer` | QnaController |
| DELETE | `/api/manager/jobs/{jobUid}` | SchedulerMgmtController |
| GET | `/api/manager/jobs/{jobUid}` | SchedulerMgmtController |
| GET | `/api/manager/jobs/{jobUid}/history` | SchedulerMgmtController |
| POST | `/api/manager/jobs/{jobUid}/control` | SchedulerMgmtController |
| GET | `/api/manager/stats/date` | SqlStatsController |
| GET | `/api/manager/stats/day` | SqlStatsController |
| GET | `/api/manager/stats/default-period` | SqlStatsController |
| GET | `/api/manager/stats/executing` | SqlStatsController |
| GET | `/api/manager/stats/logs` | SqlStatsController |
| GET | `/api/manager/stats/user-rank` | SqlStatsController |
| POST | `/api/manager/stats/executing/cancel` | SqlStatsController |
| DELETE | `/api/manager/tasks/data-migration/{taskId}` | TaskDataMigMgmtController |
| GET | `/api/manager/tasks/data-migration` | TaskDataMigMgmtController |
| GET | `/api/manager/tasks/data-migration/options` | TaskDataMigMgmtController |
| GET | `/api/manager/tasks/data-migration/{taskId}/history` | TaskDataMigMgmtController |
| POST | `/api/manager/tasks/data-migration` | TaskDataMigMgmtController |
| POST | `/api/manager/tasks/data-migration/{taskId}/copy` | TaskDataMigMgmtController |
| POST | `/api/manager/tasks/data-migration/{taskId}/execute` | TaskDataMigMgmtController |
| GET | `/api/manager/task-jobs` | TaskJobMgmtController |
| GET | `/api/manager/task-jobs/tasks` | TaskJobMgmtController |
| POST | `/api/manager/task-jobs` | TaskJobMgmtController |
| DELETE | `/api/manager/tasks/sql/{taskId}` | TaskSqlMgmtController |
| GET | `/api/manager/tasks/sql` | TaskSqlMgmtController |
| GET | `/api/manager/tasks/sql/{taskId}/history` | TaskSqlMgmtController |
| POST | `/api/manager/tasks/sql` | TaskSqlMgmtController |
| POST | `/api/manager/tasks/sql/{taskId}/copy` | TaskSqlMgmtController |
| POST | `/api/manager/tasks/sql/{taskId}/execute` | TaskSqlMgmtController |
| DELETE | `/api/manager/users/{viewid}/db-groups/{groupId}` | UserMgmtController |
| GET | `/api/manager/users` | UserMgmtController |
| POST | `/api/manager/users` | UserMgmtController (사용자 등록: `uid`, `uname`, `uemail`, `upw`, `confirmUpw` 필수, `orgNm`, `deptNm`, `description` — 가입과 같은 검사. 가입과 달리 승인된 USER 로 만든다. 아이디 · 메일이 겹치면 DUPLICATES + `body.item = "uid" / "uemail"`) |
| GET | `/api/manager/users/{viewid}` | UserMgmtController |
| PUT | `/api/manager/users/{viewid}` | UserMgmtController (사용자 정보 수정: `uname` · `uemail` 필수, `orgNm`, `deptNm`, `description`. 자기보다 권한이 낮은 사용자만 — 아니면 FORBIDDEN. 메일이 다른 사용자와 겹치면 DUPLICATES + `body.item = "uemail"`. 아이디 · 권한 · 비밀번호 · 승인 / 차단은 바꾸지 않는다) |
| POST | `/api/manager/users/{viewid}/password-reset` | UserMgmtController |
| PUT | `/api/manager/users/accept` | UserMgmtController |
| PUT | `/api/manager/users/{viewid}/block` | UserMgmtController |
| PUT | `/api/manager/users/{viewid}/db-block` | UserMgmtController |
| GET | `/api/manager/users/{viewid}/otp` | UserMgmtController (로그인 추가 인증 상태 : enabled, required, totpAllowed, emailAllowed, appRegistered, activatedDt, recoveryRemain, email, verifiedEmail, locked. 비밀키 · 코드는 주지 않는다) |
| PUT | `/api/manager/users/{viewid}/otp` | UserMgmtController (정책 저장. required, totpAllowed, emailAllowed = Y/N. 필수인데 허용 수단이 없으면 422) |
| POST | `/api/manager/users/{viewid}/otp/reset` | UserMgmtController (인증 앱 등록 · 복구 코드 · 잠금 · 진행 중인 인증을 지운다) |

## 관리자 (/api/admin)

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| GET | `/api/admin/ai/providers` | AiMgmtController (AI Provider 목록. searchValue, enabledYn=Y/N. API Key 는 apiKeySaved 로 저장 여부만) |
| GET | `/api/admin/ai/providers/names` | AiMgmtController (선택 목록, 전체) |
| GET | `/api/admin/ai/providers/{providerId}` | AiMgmtController |
| POST | `/api/admin/ai/providers` | AiMgmtController (저장. providerId 가 있으면 수정. apiKey 는 암호화 저장, 수정은 apiKeyChange=true 일 때만 교체) |
| DELETE | `/api/admin/ai/providers/{providerId}` | AiMgmtController (모델이 남아 있으면 거부) |
| GET | `/api/admin/ai/models` | AiMgmtController (AI 모델 목록. searchValue, providerId, enabledYn) |
| GET | `/api/admin/ai/models/{modelId}` | AiMgmtController |
| POST | `/api/admin/ai/models` | AiMgmtController (저장. modelId 가 있으면 수정, Provider 는 바꾸지 않는다. 기본 모델은 Provider 마다 하나) |
| DELETE | `/api/admin/ai/models/{modelId}` | AiMgmtController |
| GET | `/api/admin/ai/prompts` | AiPromptController (AI 프롬프트 목록, 내용 제외. searchValue, promptType) |
| GET | `/api/admin/ai/prompts/defaults` | AiPromptController (기본값 `resources/ai/sql-prompt_{언어}.md` 의 언어별 내용. promptType) |
| GET | `/api/admin/ai/prompts/{promptId}` | AiPromptController (내용 포함) |
| POST | `/api/admin/ai/prompts` | AiPromptController (저장. promptId 가 있으면 수정. contents 는 언어별 JSON 문자열, 내용이 바뀌면 새 버전. publish=true 면 바로 게시. 사용(Y)은 종류마다 하나) |
| DELETE | `/api/admin/ai/prompts/{promptId}` | AiPromptController (버전 이력도 함께 삭제) |
| POST | `/api/admin/ai/prompts/{promptId}/publish` | AiPromptController (게시. version 이 없으면 마지막으로 저장한 버전) |
| GET | `/api/admin/ai/prompts/{promptId}/versions` | AiPromptController (버전 이력, 최신 순, 내용 제외) |
| GET | `/api/admin/ai/prompts/{promptId}/versions/{version}` | AiPromptController (버전 하나의 내용) |
| POST | `/api/admin/ai/prompts/{promptId}/versions/{version}/restore` | AiPromptController (그 버전의 내용으로 새 버전을 만든다) |
| GET | `/api/admin/db-types` | AdminController |
| GET | `/api/admin/env/app-config` | AdminController |
| GET | `/api/admin/env/system-info` | AdminController |
| GET | `/api/admin/jdbc-url-formats` | AdminController |
| DELETE | `/api/admin/databases/{vconnid}` | AdminDbMgmtController |
| GET | `/api/admin/databases` | AdminDbMgmtController |
| GET | `/api/admin/databases/drivers` | AdminDbMgmtController |
| GET | `/api/admin/databases/jdbc-providers` | AdminDbMgmtController |
| GET | `/api/admin/databases/names` | AdminDbMgmtController |
| GET | `/api/admin/databases/{vconnid}` | AdminDbMgmtController |
| POST | `/api/admin/databases` | AdminDbMgmtController |
| POST | `/api/admin/databases/connection-check` | AdminDbMgmtController |
| POST | `/api/admin/databases/{vconnid}/connection-close` | AdminDbMgmtController |
| POST | `/api/admin/databases/{vconnid}/connection-reset` | AdminDbMgmtController |
| POST | `/api/admin/databases/{vconnid}/copy` | AdminDbMgmtController |
| POST | `/api/admin/databases/{vconnid}/password-view` | AdminDbMgmtController |
| PUT | `/api/admin/databases/{vconnid}` | AdminDbMgmtController |
| DELETE | `/api/admin/drivers/{driverProviderId}` | DriverProvierMgmtController |
| GET | `/api/admin/drivers` | DriverProvierMgmtController |
| GET | `/api/admin/drivers/db-types` | DriverProvierMgmtController |
| GET | `/api/admin/drivers/driver-classes` | DriverProvierMgmtController |
| GET | `/api/admin/drivers/{driverProviderId}` | DriverProvierMgmtController |
| POST | `/api/admin/drivers` | DriverProvierMgmtController |
| POST | `/api/admin/drivers/check` | DriverProvierMgmtController |
| GET | `/api/admin/error-logs` | ErrorLogController |
| GET | `/api/admin/managers` | ManagerMgmtController |
| GET | `/api/admin/managers/candidates` | ManagerMgmtController |
| GET | `/api/admin/managers/databases/{vconnid}` | ManagerMgmtController |
| PUT | `/api/admin/managers/databases/{vconnid}` | ManagerMgmtController |
| PUT | `/api/admin/managers/{viewid}/role` | ManagerMgmtController |
| GET | `/api/admin/content-templates` | ContentTemplateController (내용 템플릿 목록, VTCONTENT_TEMPLATE) |
| GET | `/api/admin/content-templates/{templateId}` | ContentTemplateController |
| POST | `/api/admin/content-templates` | ContentTemplateController (등록. templateId(영문 · 숫자 · - · _), templateName, templateType=TEXT/HTML, templateCont, templateDesc, sendUser, sendSubject, useYn=Y/N) |
| PUT | `/api/admin/content-templates/{templateId}` | ContentTemplateController (수정) |
| DELETE | `/api/admin/content-templates/{templateId}` | ContentTemplateController |
| POST | `/api/admin/content-templates/preview` | ContentTemplateController (sendSubject, templateCont 에 예시 값을 넣은 결과 : subject, content, variables) |

## 인증 / 가입 / 설치 / 파일 / 공통

| 메서드 | 경로 | 컨트롤러 |
|---|---|---|
| GET | `/api/setup` | AppSetupController |
| GET | `/setup, /setup/` | AppSetupController |
| GET | `/api/setup/install/progress` | AppSetupController |
| POST | `/api/setup/install` | AppSetupController |
| POST | `/api/setup/driver` | AppSetupController |
| GET | `/api/auth/me` | AuthApiController |
| GET | `/api/auth/password/reset-mode` | AuthApiController |
| GET | `/api/auth/password/token-check` | AuthApiController |
| POST | `/api/auth/password/reset` | AuthApiController |
| POST | `/api/auth/password/reset-mail` | AuthApiController |
| GET | `/api/files/images/{fileId}` | DownloadController |
| POST | `/api/files/text-download` | DownloadController |
| GET | `/api/admin/driver-files/{fileId}/download` | FileDownloadController |
| GET | `/api/files/download` | FileDownloadController |
| GET | `/api/files/{fileId}/download` | FileDownloadController |
| GET | `/api/manager/backup-files/{histSeq}/download` | FileDownloadController |
| POST | `/api/files` | FileUploadController |
| POST | `/api/files/images` | FileUploadController |
| GET | `/api/join/email-check` | JoinController |
| GET | `/api/join/id-check` | JoinController |
| POST | `/api/join` | JoinController |
| GET | `/api/progress/{progressUid}` | ProgressInfoController |

## 비고
- **로그인 추가 인증(OTP, 2026-12-28)**: `varsql.properties` 의 `varsql.login.otp.enabled=true` 로 켠다(기본 false). 켜면 매니저가 "필수 아님" 으로 둔 사용자를 뺀 전원이 비밀번호 뒤에 추가 인증을 한다. 정책이 없는 사용자는 필수 · 인증 앱만 허용이고, 인증 앱을 등록하지 않았으면 다음 로그인에서 등록한다.
  - 모든 단계가 `POST /login_check`(ajax) 이다. `vsql_login_id`, `vsql_login_password` 에 `otpAction`(app : 인증 앱 코드, confirm : 등록 확인, send : 메일 보내기, email : 메일 코드, recovery : 복구 코드, enroll : 메일 코드로 본인 확인 뒤 인증 앱 다시 등록) 과 `otpCode` 를 더해 보낸다.
  - 추가 인증이 남았으면 HTTP 200 에 `body.item = {otpStatus, emailAvailable, appAvailable, canEnroll, setupKey}`. otpStatus : REQUIRED, SETUP(setupKey = 인증 앱에 넣을 Base32 키), UNAVAILABLE, SENT, SEND_FAILED, RATE_LIMIT, INVALID, LOCKED. 이때는 로그인되지 않은 상태다(다른 API 는 resultCode 401).
  - 성공 응답은 기존 로그인 사용자 정보이고, 인증 앱 등록을 막 마쳤으면 `recoveryCodes`(24자 16진수 10개)를 이번 한 번만 함께 준다.
  - 규칙 : 인증 요청 10분, 메일 코드 5분, 5번 틀리면 5분 잠금, 메일은 60초 간격 · 10분에 3번, TOTP 는 RFC 6238(SHA1, 30초, 6자리, 앞뒤 1칸 허용, 같은 코드 재사용 불가). 비밀키는 암호화, 메일 코드는 HMAC, 복구 코드는 BCrypt 로 저장한다. 인증 요청은 로그인 세션에 묶인다.
  - SSO 로그인은 추가 인증을 하지 않는다. 자동 로그인(remember-me)으로 들어올 때는 다시 묻지 않는다. 켜져 있으면 ajax 가 아닌 로그인(HTTP Basic 등)은 거절한다.
  - 메일 문구 : 관리자 > 내용 템플릿 관리의 ID `otpEmailSend` 템플릿(사용 Y, 본문에 `${otpCode}`)을 쓰고, 없으면 기본 문구. 이 템플릿은 기본 데이터(`config/db/data/table/VTCONTENT_TEMPLATE.json`)로 설치 · 다음 기동 때 한 번 들어간다(관리자가 지우면 다시 생기지 않는다). 변수 `${otpCode}`, `${expiresMinutes}`.
  - 테이블(변경 이력 varsql_12) : VTUSER_OTP_POLICY, VTUSER_TOTP, VTUSER_TOTP_RECOVERY, VTUSER_OTP_LIMIT, VTLOGIN_CHALLENGE, VTLOGIN_EMAIL_OTP, VTCONTENT_TEMPLATE.
- `PUT /api/user/password`: `currPw`, `upw`, `confirmUpw` 필수. 확인 불일치 422, 현재 비밀번호 틀림 `resultCode` 50001(`VarsqlAppCode.COMM_PASSWORD_NOT_VALID`).
- `PUT /api/user/profile`: 보낸 항목으로 사용자 정보를 덮어쓴다(빠진 항목은 비워진다). 화면은 모든 항목을 보낸다.
- 쪽지: `POST /api/user/notes/resend` 는 받은 쪽지에만 답장(원래 보낸 사람에게 감). `GET /api/user/notes/{noteId}/replies` 는 보낸 사람 / 받은 사람만.
- `POST /api/user/notes`: `noteTitle`(필수, 1000자), `noteCont`, `recvId`(받는 사람 viewid, `;;` 구분, 1~100명, 있는 사용자만. 아니면 422 `body.item` = `recvId`).
- `GET /api/user/users?searchValue=`: 쪽지 받는 사람 검색(이름 / 아이디, 관리자 제외). 검색어 없으면 빈 목록. 항목 `{viewid, uid, uname, orgNm, deptNm}`.
- `GET /api/user/notes/messages?viewMode=new`: 읽지 않은 받은 쪽지(상단 알림).
- 실시간 알림: STOMP 엔드포인트 `/ws/topic`(SockJS, 일반 WebSocket 은 `/ws/topic/websocket`), 구독 `/user/topic/{본인 viewid}`. 본문 `{type, message, item}`: `USER_BLOCK`(로그아웃), `USER_DB_BLOCK`(`item.vconuid` = conuid), 그 밖은 새 쪽지.
- SQL 파일 탭(`POST /api/databases/{conuid}/sql-files`, `mode`): `newfile`(sqlTitle, sqlCont → `body.item.sqlId`, 탭은 만들지 않음) → `addTab`(sqlId, prevSqlId=마지막 탭), `viewTab`(sqlId), `query`(sqlId, sqlCont, editorCursor JSON `{lineNumber, column}`), `title`(sqlId, sqlTitle), `moveTab`(sqlId, prevSqlId=옮긴 뒤 앞 탭, 맨 앞이면 prevSqlId 비우고 firstSqlId=원래 첫 탭), `delTab` / `delTab-other` / `delTab-all`(sqlId, len=남는 탭 수). 모두 본인 파일만. `query` 에 `sqlParam` 을 보내면 파라미터도 저장한다.
- SQL 파라미터: `POST .../sql/execute` 에 `sqlParam`(JSON 객체 문자열, 예: `{"commentId":"1"}`)을 보내면 SQL 의 `#{이름}` / `${이름}` 에 값을 넣어 실행한다(기존 엔진 그대로). 저장 형식도 같다(`VTSQL_SQLFILE.SQL_PARAM`).
- 목록 API 의 페이징은 `page`, `pageSize`, `searchValue` 파라미터, 응답 `body.pagination` = `{page, pageSize, totalCount, totalPages}`.
- `GET /api/auth/password/reset-mode`: `body.item` 은 `EMAIL` 또는 `MANAGER`. `POST /api/auth/password/reset-mail` 은 EMAIL 모드가 아니면 403.
- `POST /api/join`: 값 검증 실패와 비밀번호 확인 불일치는 422(`body.item` 에 필드 이름), 아이디 / 이메일 중복은 409(`body.item` = `uid` / `uemail`, 서버가 둘 다 확인).
- 검증 / 없는 대상(2026-12-22 정리, 상세는 docs/11 2절): DB 연결 저장의 비밀번호 확인 불일치 422 `confirmPw`, DB 비밀번호 보기의 틀린 비밀번호 422 `userPw`, 빈 Q&A 답변 422 `answer`, 이름 없는 새 SQL 파일 422 `sqlTitle`, INSERT_UPDATE 데이터 이관의 행 키 누락 422 `tableRowKey`, 가져오기 파일 확장자 422 `file`, 없는 객체 종류 422 `objectType`, 통계 날짜 형식 422. 없는 사용자 / DB / 용어 / 질문 / 스케줄 / 실행 이력은 404.
- `GET /api/databases/{conuid}/plugins/glossary`: `page`, `pageSize` 로 자르고 `pagination` 을 준다. `POST .../export/table-data/download`: 일부 테이블이 실패하면 `body.metadata.failedTables`(이름 목록), 모두 실패하면 오류. `GET /api/user/files/{fileId}`: 엑셀 파일은 `item.binary = true`(내용 없음). `POST /api/manager/jobs/{jobUid}/control`: RUN 인데 스케줄러에 Job 이 없으면 404. 스케줄 저장(`/api/manager/data-backups`, `ddl-backups`, `task-jobs`): 틀리거나 다시 실행되지 않는 cron 422 `cronExpression`, JSON 이 아닌 jobData 422 `jobData`, 다른 종류의 jobUid 422 `jobUid`, 없는 DB 404.
- `GET /api/databases/{conuid}` 와 `GET /api/databases/{conuid}/workspace` 는 같은 API 다 (DB 진입: 권한 검사 + 접속 이력).
- 게시판 글 수정은 multipart 이므로 `POST /.../articles/{articleId}` 로 받는다.
- 설정 화면은 React(`{컨텍스트}/app/setup`)다. JSP 설정 화면용 `GET /setup`, `POST /setup/install` 은 없앴다(2026-12-23).
- 설치 body 의 `appInfo.useAiData` 가 `N` 이면 AI 기본 데이터(`config/db/data/table/VTAI_*.json`)를 넣지 않고 변경 이력에 `state=skip` 으로 남긴다(다음 시작 때도 넣지 않는다). 값이 없으면 넣는다(React 설치 화면은 이 값을 보내지 않아 항상 넣는다). DB 종류 / 드라이버 종류(`VTDBTYPE.json`, `VTDBTYPE_DRIVER_TYPE.json`)는 이 값과 상관없이 항상 넣는다. 설치 로그에는 비밀번호를 남기지 않는다.
- 서버 설정 파일(2026-12-28): 설치하면 설치 경로에 `config/application.properties` 를 만든다(원본 `config-template/application.properties`, 값은 모두 주석 — 이미 있으면 그대로 둔다). 서버가 뜰 때 `ConfigurationFilePath` 가 `spring.config.additional-location=optional:file:{설치 경로}/config/` 를 지정해 Spring Boot 가 war 안의 `application.properties` 위에 겹쳐 읽는다(파일이 없으면 war 안의 값만). 주석을 푼 줄만 바뀌고, 다시 시작해야 반영된다. 명령줄 인자(`start.bat` 의 `--server.port`)가 이 파일보다 앞선다. `-Dspring.config.additional-location` 이나 환경 변수로 직접 지정했으면 그 값을 쓴다
- 설치 body 의 `appInfo.useOtp` 가 `Y` 이면 로그인 추가 인증(OTP)을 켠다(`varsql.properties` 의 `varsql.login.otp.enabled=true`). 값이 없거나 `Y` 가 아니면 `false`(기본 사용 안 함). 설치 뒤에는 그 값을 바꾸고 다시 시작한다(2026-12-28).
- `GET /api/setup/install/progress` 는 `{state, step, total, stage}` 를 준다. state 는 READY / RUNNING / DONE / FAILED, stage 는 CONFIG → META_DB → ADMIN → TEST_DB(예제 DB 를 만들 때만) 순서다. 설치 중에 설치를 다시 요청하면 거부한다(resultCode 403).
- `GET /api/setup` 의 `dbTypes` 는 고를 수 있는 메타 DB 종류(`type, label, embedded, urlExample, driverClass, driverAvailable`)다. h2(기본), mysql, mariadb, oracle, sqlserver, postgresql, cubrid (tibero 는 2026-12-25 에 설치 목록에서 뺐다. 접속 DB 로는 그대로 쓴다). `driverAvailable` 은 JDBC 드라이버를 쓸 수 있는지다: 서버 클래스 경로 또는 설치 화면에서 올린 jar(기본 배포에는 H2 드라이버만 있다).
- `POST /api/setup/driver` 는 메타 DB 의 JDBC 드라이버 jar 를 올린다(multipart: `type`, `file` 여러 개). 고른 종류의 드라이버 클래스가 들어 있는 jar 만 받아 `{설치 경로}/jdbcDriver/meta` 에 두고, 바뀐 `dbTypes` 를 돌려준다. 드라이버가 이미 있는 종류 · jar 가 아닌 이름 · 파일당 50MB 초과 · 5개 초과는 거부한다(resultCode 422). 서버를 다시 시작하지 않고 설치에 쓰고, 다시 시작한 뒤에도 그 폴더에서 읽는다(`MetaDbDriverLoader`). 설치가 끝난 서버에는 이 API 가 없다.
- 설치 요청의 `dbInfo` 는 h2 면 `{type, pw, confirmPw}`(2026-12-24 부터 비밀번호 필수), 다른 DB 면 `{type, url, username, pw}`. 종류와 맞지 않는 주소 · 없는 드라이버 · 연결 실패는 설정 파일을 만들기 전에 거부한다. 스키마는 `varsql-core` 의 `config/db/changeset/{type}/varsql_N.xml` 로 만든다(h2 밖의 파일은 한 문장씩 `~` 로 구분). h2 가 아니면 설치 경로에 `config/hibernate.properties`(dialect 비움) 와 `config/quartz.properties`(DB 별 driverDelegateClass) 를 함께 만든다. 실제 DB 에서는 검증하지 못했다(H2 호환 모드로만 실행).
- 내부 DB 비밀번호(2026-12-24): h2 는 설치 화면에서 새 비밀번호를 받는다(4~100자, 공백 불가, `confirmPw` 를 보내면 같아야 한다. 예전에는 고정 값이었다). 모든 DB 종류의 비밀번호는 `config/db.xml` 에 `ENC(암호문)` 으로 넣는다(`DbConfigPassword`, 키 · 방식은 `varsql.properties` 의 `varsql.db.pw.secret.key` / `varsql.db.pw.crpyto` — 접속 정보 비밀번호와 같은 키). 읽을 때 `ENC(...)` 가 아니면 평문으로 보고 그대로 쓰므로 예전 설치의 db.xml 은 그대로 동작한다. 키를 바꾸면 db.xml 의 값도 다시 넣어야 한다(평문으로 넣어도 된다). 예제 DB(testdb)는 비밀번호 없이 만든다.
- Oracle 을 내부 DB 로 설치(2026-12-24 확인: Oracle Database Free 23 docker + 설치 화면에서 올린 ojdbc11 23.26): ① Quartz delegate 는 `StdJDBCDelegate` 를 쓴다 — `OracleDelegate` 는 `oracle.sql.BLOB` 을 직접 써서, 올린 드라이버(별도 클래스 로더)로는 `NoClassDefFoundError` 로 서버가 뜨지 않았다. ② 내부 DB 데이터소스에 `oracle.jdbc.sendBooleanAsNativeBoolean=false` 를 준다(`DBConfigurer`) — 23 드라이버가 boolean 을 BOOLEAN 타입으로 보내 Quartz 의 `VARCHAR2(1)` 칼럼에서 ORA-12899 가 났다. 이미 Oracle 로 설치한 서버는 `config/quartz.properties` 의 `driverDelegateClass` 를 `org.quartz.impl.jdbcjobstore.StdJDBCDelegate` 로 직접 바꿔야 한다. 테스트용 Oracle 은 `F:\97.dockers\oracle\docker-compose.yml`(호스트 포트 15210 — 1521 은 이 PC 의 Windows 예약 포트 범위).
- PostgreSQL · MySQL · MariaDB · SQL Server 를 내부 DB 로 설치(2026-12-24 확인: docker 의 PostgreSQL 17 + postgresql 42.2.12, MySQL 8.4 + mysql-connector-java 8.0.18, MariaDB 11.4 + mariadb-java-client 2.5.3, SQL Server 2022 + mssql-jdbc 6.4.0): 설치 화면에서 드라이버 jar 올리기 → 틀린 비밀번호 거부 → 설치 → 재기동 → 화면 입력 테스트(`tests/e2e`)까지 통과했다. MySQL 8.4 는 JDBC URL 에 `allowPublicKeyRetrieval=true&useSSL=false` 가 있어야 접속된다. SQL Server 는 DB 와 계정을 미리 만들어 둔다. 이때 고친 것: ① `VTBOARD_COMMENT.ARTICLE_ID` 는 칼럼이 VARCHAR 라 엔티티 값을 문자열로 보낸다(`LongToStringConverter`. PostgreSQL 은 문자열 칼럼과 숫자를 비교하지 못해 댓글 조회가 실패했다) ② 드라이버 클래스를 직접 입력한 JDBC 제공자를 쓰는 접속 DB 도 열린다(`ConnectionInfoComponent`. 예전에는 NullPointerException) ③ MySQL / MariaDB 접속 DB 의 기본 스키마는 DB 이름이다(예전에는 `계정@호스트` 가 되어 객체 목록이 비었다) ④ SQL Server 접속 DB 는 스키마(`dbo` 등)를 골라 객체를 찾는다(`DBVenderType.SQLSERVER` 의 useDatabaseName=false. 예전에는 DB 이름을 스키마로 넘겨 테이블 · 뷰 목록이 비었다. 스키마 선택 목록은 접속한 DB 의 스키마 목록이다) ⑤ SQL Server 는 H2 처럼 버전으로 매퍼를 나눈다(`SqlserverDBMeta` 버전 목록, 접속 DB 의 "DB 버전"): `11.0.0`(2012 이상, 기본)은 `sqlserverMapper.xml`, `10.0.0`(2008 이하)은 `sqlserverMapper-10.0.0.xml`. 차이는 시퀀스(`sys.sequences`) 조회뿐이고 두 버전 모두 스키마 방식이다. 인덱스 · 시퀀스 · 프로시저 · 함수 · 트리거 목록과 메타 · DDL 조회도 고른 스키마로 거른다(전에는 테이블 · 뷰만 걸러 다른 스키마의 객체가 섞였다). 두 파일이 어긋나지 않는지는 `SqlserverMapperTest` 가 본다. ⑦ SQL Server 메타 · DDL 전수 확인(2026-12-25, 두 스키마의 객체 86개 + 시퀀스 5개)에서 고친 것: 인덱스가 칼럼마다 한 행씩 나오던 것(`IndexInfoHandler` 공통 결함), INCLUDE 칼럼이 키 칼럼으로 나오던 것, 프로시저 · 함수 인자의 자료형 누락, 트리거의 이벤트(여러 개) · 시점, 시퀀스의 최댓값 · 캐시 · 순환과 DDL 시작값(전에는 항상 1), 자료형 표기(`(max)`, `binary(n)`, `datetime2(n)`, 틀린 `real(24)`), 테이블 DDL 의 IDENTITY · 계산 칼럼. 화면이 만든 DDL 20개는 빈 DB 에 실행해 오류가 없음을 확인했다 ⑧ SQL 결과와 데이터 내보내기에서 NULL 인 숫자(tinyint · smallint · int · bigint · float · real · double)가 0 으로 나오던 것과 부호 없는 TINYINT 의 128 이상이 음수로 나오던 것을 고쳤다(`DefaultDataType`, 모든 DB 공통. `DefaultDataTypeNullTest`) 2008 이하 실제 DB 로는 검증하지 못했다(도커 이미지는 2017 부터) ⑥ 관리자 Database 관리에서 저장된 "DB 버전"이 선택 상자에 보이지 않고 그대로 저장하면 지워지던 것을 고쳤다(`DatabasesPage`)
- 설치가 끝나고 다시 시작한 서버는 `GET /api/setup` 에 로그인 필요(resultCode 401)로 답한다. 설치 완료 화면의 "다시 시작 확인"이 이것으로 판단한다.
- CUBRID 를 내부 DB 로 설치(2026-12-25 확인: docker 의 CUBRID 11.3 + 설치 화면에서 올린 CUBRID JDBC 10.1.3): ① 연결 확인에서 `setNetworkTimeout` 을 지원하지 않는 드라이버(`UnsupportedOperationException`)는 건너뛴다(`JdbcUtils`). ② 설치 스크립트(`changeset/cubrid/varsql_1.xml`)의 `BLOB NOT NULL` 은 CUBRID 가 받지 않아 `BLOB` 으로, `BIT(1)` 은 boolean 값을 넣을 수 없어 `SMALLINT` 로 바꿨다(Quartz 테이블). ③ Quartz delegate 는 `com.varsql.web.scheduler.quartz.CubridJdbcDelegate` 를 쓴다 — Quartz 의 `CUBRIDDelegate` 는 c3p0 와 CUBRID 드라이버 클래스를 직접 써서 서버가 뜨지 않는다. ④ Spring Batch 자동 구성은 뺐다(`BatchStatus` 값만 쓴다. 자동 구성은 CUBRID 를 몰라 "Unable to detect database type" 으로 서버가 뜨지 않았다). ⑤ 설치가 실패하면 만든 설정 파일을 지우는데, 쓰기 스트림을 닫지 않아 Windows 에서 지워지지 않던 것을 고쳤다(남은 `db.xml` 과 새 암호화 키가 맞지 않아 재설치 뒤 서버가 뜨지 않았다). 남은 것: CUBRID 11.2 이상의 일반 계정은 `db_trigger` 를 조회할 수 없어 트리거 DDL 이 비어 나온다(목록 · 정보는 `db_trig` 로 나온다).
- 전 DB 점검(2026-12-25: H2 · Oracle · PostgreSQL · MySQL · MariaDB · SQL Server · CUBRID 를 각각 내부 DB 로 한 서버에서 7 종 접속을 모두 등록해 확인)에서 고친 것: ① `sql/execute` 결과의 DECIMAL / NUMERIC NULL 이 0 으로 오던 것(Oracle NUMBER 는 모두 해당) → `null`. ② JavaScript number 범위(2^53 - 1)를 넘는 BIGINT 와 15 자리를 넘는 DECIMAL 은 문자열로 준다(브라우저에서 9007199254740993 이 …992 로 바뀌었다. 내보내기는 숫자 그대로). ③ PostgreSQL 의 `int2 / int4 / int8 / float4 / float8` 결과 칼럼이 문자열로 처리되던 것 → 숫자형. ④ MySQL · MariaDB 의 인덱스 · 트리거 메타 조회가 `and and (` 문법 오류, 뷰 · 테이블 이름 조건이 없는 칼럼(`tbl.name`)을 써서 실패하던 것. 여러 문장을 한 번에 실행하면 조회 결과가 나온 문장에서 멈추는 것은 기존 동작이다. MariaDB 객체 메뉴에 Sequence 를 추가했다(10.3 이상. 목록은 `INFORMATION_SCHEMA.TABLES` 의 `TABLE_TYPE = 'SEQUENCE'`, 정보 · DDL 은 시퀀스를 직접 조회한다. `information_schema.SEQUENCES` 는 11.5 부터라 쓰지 않는다).
- JSP 는 모두 없앴다(2026-12-23): `src/main/webapp`(JSP, 태그, webstatic), JSP 태그 클래스, 화면만 그리던 컨트롤러(`/database/menu/**`, `/database/extension/**`, `/manager`, `/help`, `/common/helpPage`). 예전 화면 주소는 React 화면으로 보낸다: `/` → `/app/`, `/login` → `/app/login`, `/lostPassword` → `/app/lost-password`, `/resetPassword?token=` → `/app/reset-password?token=`, 그 밖에 없는 화면 주소(`/user`, `/manager` …)는 로그인 전이면 `/app/login`, 로그인 후면 `/app` + 같은 경로. `/error/{이름}` 은 JSON(404 / 403 / 500)으로 답한다.
- 작업 화면 도구 파라미터(기존 화면과 같음): 명세서 `POST .../export/spec/download` `prefVal`=`{exportName, schema, sheetFlag, addTableDefinitionFlag, tables:[{name}], columns:[{code,title,custom}]}`. DDL `POST .../export/ddl/download` `prefVal`=`{exportName, exportInfo:{유형:[{name}]}}`. 테이블 데이터 `POST .../export/table-data/download` `prefVal`=`{conuid, schema, exportType, exportItems:[{name, condition}], fileName, limit, charset}` → `body.item` 은 기존 다운로드 주소(`/file/download?contId=&fileId=`), 화면은 `fileId` 로 `/api/user/files/{fileId}` 내려받기.
- 결과 내려받기 `POST .../sql/grid-download`: `exportType`(CSV / JSON / XML / EXCEL), `headerInfo`(결과 컬럼 JSON), `gridData`(행 JSON), `fileName`. 테이블 하나 데이터 `POST .../sql/export`: `objectName`, `exportObjectName`, `exportType`(SQL / CSV / JSON / XML / EXCEL), `columnInfo`, `conditionQuery`, `limit`, `charset`.
- 파일 가져오기: `POST .../files/upload`(multipart: `div`=import, `fileExtensions`, `file`) → `POST .../files/import`(`importType` sql / json / xml, `fileIds` 쉼표 구분, `progressUid`). 결과 `{fileId, fileName, resultCount, resultCode(200 성공), message}`.
- 백업 결과 파일: `GET /api/manager/backup-files/{histSeq}/download`(매니저 / 관리자).
