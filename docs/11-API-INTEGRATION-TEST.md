# 11. Frontend ↔ Backend API 전수 연동 테스트

- 실행일: 2026-12-22
- 방식: Mock 없이 **화면의 API 모듈(`frontend/src/**/apis`) → 실제 HTTP → Backend → DB**. vitest(happy-dom)에서 화면이 쓰는 함수를 그대로 부르고, 요청 / 응답을 모두 기록해 Backend 엔드포인트에 매핑했다.
- 대상 서버: `backend/build/dev-varsql-apitest-home`(연동 테스트 전용 설치 경로, 포트 12348). **테스트 데이터는 지우지 않고 이 DB 에 남겼다.** 계정 정보는 그 경로의 `apitest-state.json`.
- 테스트 소스: `frontend/tests/integration/*.it.ts`(11개 파일 58개 테스트, `pnpm test` 에는 포함되지 않는다). `09-hardening.it.ts` 는 2차로 고친 Validation / 오류 처리, `10-schedule.it.ts` 는 스케줄 등록 · 수정 확인

## 1. 실행 방법

```sh
# 1) 서버 (backend/ 에서)
java -Dcom.varsql.resource.root=<설치 경로> -Dvarsql.quartz.config.disable=Y -Dfile.encoding=UTF-8 \
  -jar <war> --server.port=12348 --server.servlet.context-path=/varsql
# 2) 테스트 (frontend/ 에서). 파일 이름 일부를 주면 그 파일만 돈다
VARSQL_IT_HOME=<설치 경로> VARSQL_IT_STATE=<설치 경로>/apitest-state.json VARSQL_IT_H2_JAR=<h2 jar> \
  node tests/integration/run.mjs [00-setup ...]
```

- 기록: `tests/integration/.out/`(git 제외) — `requests.jsonl`(요청), `samples.jsonl`(응답 표본), `cases.jsonl`(시나리오별 확인 결과)
- 다시 돌려도 되게 만들었다. 남기는 데이터는 있으면 재사용하고, 삭제 확인은 그때마다 따로 만든 데이터로 한다.

## 2. 결과 요약

| 항목 | 수 |
| --- | --- |
| 총 API (Backend `/api/**` 매핑) | 221 |
| 테스트 완료(실제 호출) | 215 |
| PASS | 211 |
| FAIL | 0 |
| 미확인(호출했지만 정상 응답을 얻지 못함, 모두 Frontend 미사용 API) | 4 |
| 미테스트 | 6 (2개는 최초 설치 실행 때 PASS, 4개는 Frontend 미사용) |

- Frontend 가 쓰는 API 는 모두 Backend 에 있다(Endpoint 불일치 0). Backend 에만 있는 API 는 13개(표의 "Frontend 미사용").
- `/login_check`, `/logout` 은 `/api` 밖(Spring Security)이며 인증 테스트에서 확인했다.

### 응답 규약(실제 구현)

- API 오류는 **HTTP 200 + `header.resultCode`**(401, 403, 404, 409, 422, 500, 업무 코드)로 온다. HTTP 401 은 `/login_check` 실패뿐이다. 그래서 HTTP 400 / 404 / 409 / 500 상태 코드 자체는 테스트하지 않고 `resultCode` 로 확인했다.
- 권한: 로그인 안 함 → 모든 영역 401. GUEST → `/api/guest/**` 만. USER → manager / admin 403. MANAGER → admin 403, 맡지 않은 DB 403. 차단 계정 → 로그인 실패(HTTP 401).

### 고친 것(명백한 연동 오류, 재테스트 PASS)

| 대상 | 문제 | 수정 |
| --- | --- | --- |
| `POST /api/admin/databases/connection-check` | 저장하지 않은 새 연결에서 "연결 확인" → NPE 500 | `AdminDbMgmtServiceImpl.connectionCheck`: vconnid 가 없으면 고른 드라이버(vdriver)로 확인 |
| `POST /api/admin/drivers` | 새 드라이버 저장 → 500(화면이 보낸 빈 id 를 수정으로 처리) | `DBTypeDriverProviderRequestDTO.toEntity`: 빈 id 는 null |
| `/api/manager/jobs/{jobUid}` (상세 / 삭제 / 제어 / 이력) | 매니저가 Task Job 을 열면 403(자리 값 vconnid `task` 를 DB 로 검사) | `ManagerDbAccessService.checkJob`: 작업 실행 스케줄은 VCONNID 를 보지 않음(묶인 Task 의 DB 는 그대로 검사) |
| 화면 타입 `schemaList` | 스키마 보기를 끈 DB 는 `schemaList` 가 응답에 없음 | `apis/tools.ts` 의 `schemaList` 를 선택 항목으로 |

### 2차로 고친 것(Validation / 오류 처리, `09-hardening.it.ts` 로 확인)

검증 오류는 422(`DATA_NOT_VALID`) + `body.item`(항목 이름), 없는 대상은 404(`NOT_FOUND`), 중복은 409 로 맞췄다. 정상 요청의 동작은 바꾸지 않았다.

| 대상 | 전 | 후 |
| --- | --- | --- |
| `POST /api/join` | 같은 이메일로 가입됨 | 409 + item `uemail`(아이디는 `uid`). 가입 화면이 이메일 칸에 표시 |
| `POST` / `PUT /api/admin/databases` | 비밀번호 확인이 달라도 저장 | 422 item `confirmPw` |
| `GET` / `DELETE /api/admin/databases/{vconnid}`, 복사, 비밀번호 보기 | 없는 id → 500 | 404 |
| `POST /api/admin/databases/{vconnid}/password-view` | 틀린 내 비밀번호 → 500 | 422 item `userPw` |
| `PUT /api/admin/managers/{viewid}/role` | 없는 사용자 → 500 | 404 |
| `PUT /api/manager/users/{viewid}/block`, `GET /api/manager/users/{viewid}` | 없는 사용자 → 500 / 빈 성공 | 404 |
| `DELETE /api/manager/glossary/{wordIdx}` | 없는 번호 → 성공 | 404 |
| `PUT /api/manager/qna/{qnaid}/answer` | 빈 답변 저장, 없는 질문 → 500 | 422 item `answer` / 404 |
| `GET /api/manager/stats/date`, `/day`, `/user-rank` | 날짜 형식 오류 → 500 | 422 |
| `GET /api/manager/common/objects[/metadata]`, `GET /api/databases/{conuid}/objects[/metadata, /ddl]` | 없는 객체 종류 → 500 | 422 item `objectType` |
| `POST /api/manager/tasks/data-migration` | INSERT_UPDATE 에 행 키가 없어도 저장(실행 때 실패) | 422 item `tableRowKey`. 화면 검증 추가 |
| `GET /api/manager/jobs/{jobUid}` | 없는 스케줄 → 빈 값 성공 | 404 |
| `POST /api/manager/jobs/{jobUid}/control` | RUN 인데 스케줄러에 Job 이 없으면 NPE 500 | 404 + "save the schedule again". 틀린 mode → 422. PAUSE / RESUME 은 그대로 |
| `GET /api/user/batch-histories/{histSeq}` | 없는 번호 → 500 | 404(`GlobalExceptionHandler` 가 core `NotFoundException` 을 404 로) |
| `POST /api/databases/{conuid}/sql-files` | 이름 없는 새 파일이 만들어짐 | 422 item `sqlTitle` |
| `POST /api/databases/{conuid}/files/upload` | 확장자 확인 없음(.exe 도 올라감) | `fileExtensions` 에 없는 확장자 → 422 item `file` |
| `POST /api/databases/{conuid}/export/table-data/download` | 실패한 테이블이 있어도 성공 | 모두 실패 → 오류. 일부 실패 → 파일 + `metadata.failedTables`, 화면 경고 |
| `GET /api/databases/{conuid}/plugins/glossary` | pagination 없이 전체 목록 | 페이지 단위 + pagination |
| `GET /api/user/files/{fileId}` | 엑셀도 글자로 읽어 응답 | `binary: true`(내용 없음). 화면은 "미리 볼 수 없는 파일" 안내 |

### 스케줄 등록 · 수정 점검(`10-schedule.it.ts`, 스케줄러를 켠 서버에서 확인)

| 문제 | 수정 |
| --- | --- |
| 틀린 / 빈 cron 식으로 저장 → 500 | 저장 전 검사(`SchedulerMgmtServiceImpl.validateSave`): 422 item `cronExpression`. 다시는 실행되지 않는 식(지난 연도)도 422 |
| 없는 DB 로 저장 → NPE 500 | 404 |
| 깨진 jobData(JSON 아님)도 저장되고 실행 때 실패 | 422 item `jobData` |
| 다른 종류의 API 로 수정(예: DDL 백업을 Task Job 으로)하면 jobGroup 이 바뀌어 스케줄러에 같은 Job 이 두 그룹으로 등록 | 422 item `jobUid`(종류는 바꿀 수 없다) |
| Job 은 있는데 주기 트리거가 없으면 수정이 NPE | 트리거만 새로 건다(`JOBServiceUtils.updateJobInfo`) |
| 화면: 주기를 고쳐 저장해도 트리거의 다음 실행 시각이 그대로 보임 | 저장 뒤 상세를 다시 읽는다 |
| 화면: 일정을 빠르게 바꿔 고르면 이전 일정의 트리거가 늦게 와서 덮어씀 | 마지막 요청의 응답만 쓴다 |
| 화면: 데이터 백업에서 DB 를 바꿔도 이전 DB 의 스키마 / 테이블이 남음 | DB 를 바꾸면 스키마 / 테이블을 비운다 |
| 화면: 지금 실행 트리거가 주기 트리거와 이름이 같아 트리거 표의 행 id 가 겹침 | 그룹까지 붙인 id |
| 화면: 서버가 화면에 자리가 없는 항목(jobData, jobUid)의 오류를 주면 아무 표시가 없음 | 알림으로도 보여 준다 |

확인한 정상 동작: 이름 / 주기 / 설정 / 설명 / DB 수정이 목록 · 상세 · 트리거에 반영, 멈춘 스케줄은 수정해도 멈춘 채, 스케줄러에 없는 스케줄은 수정 저장으로 다시 등록, 수정 뒤 지금 실행.

### 그대로 둔 것(설계로 판단)

- `POST /api/auth/password/reset-mail`: 초기화 방식이 MANAGER 인 설정에서는 없는 계정도 403
- SQL 실행: 빈 SQL 은 결과 0개로 성공, 여러 문장은 첫 조회 결과에서 멈춤
- AI SQL: Provider 연결 실패 / 빈 질문 / 없는 모델 id 는 resultCode 200 + `resultStatus: FAILED` 와 `failCode` 로 알린다
- 스케줄러 저장소를 쓰지 않는 기동(`-Dvarsql.quartz.config.disable=Y`)에서는 다시 띄우면 등록된 Job 이 사라진다. 그때 RUN 은 404 로 안내한다(자동 재등록은 하지 않음)

### 확인하지 못한 것

- 실제 AI 응답(연결 가능한 Provider 없음), 비밀번호 초기화 메일 발송, 스케줄의 Cron 시각 실행과 백업 파일 내려받기(정상) — 바로 실행(RUN)과 실행 이력 생성은 확인, 진행 상태(progress) 폴링
- 화면 타입과 응답의 비교는 테스트에서 쓰는 필드 위주로 했다. 모든 타입의 모든 필드를 기계적으로 대조하지는 않았다
- 브라우저 화면 단위 확인은 이번 범위에서 하지 않았다(API 모듈 단위 호출)

## 3. API 별 결과

"호출 n회"는 최종 재실행의 기록이다. 오류 응답 수는 일부러 만든 실패 시나리오(Validation, 권한, 없는 대상)를 포함한다.

| 기능 | API | Method | Frontend | Backend | 결과 | 비고 |
| --- | --- | --- | --- | --- | --- | --- |
| admin / jdbc-url-formats | `/api/admin/jdbc-url-formats` | GET | admin/apis#fetchJdbcUrlFormats | AdminController.jdbcUrlFormats | PASS | 호출 1회(성공 1) |
| admin / db-types | `/api/admin/db-types` | GET | (직접 호출) | AdminController.dbTypes | PASS | Frontend 미사용(화면은 /api/admin/drivers/db-types) · 호출 1회(성공 1) |
| admin / env | `/api/admin/env/app-config` | GET | admin/apis#fetchAppConfig | AdminController.appEnv | PASS | 호출 1회(성공 1) |
| admin / env | `/api/admin/env/system-info` | GET | admin/apis#fetchSystemInfo | AdminController.systemInfo | PASS | 호출 1회(성공 1) |
| admin / databases | `/api/admin/databases` | GET | admin/apis#fetchDatabases | AdminDbMgmtController.dblist | PASS | 호출 8회(성공 4, 오류 응답 401×1 403×3) |
| admin / databases | `/api/admin/databases/names` | GET | admin/apis#fetchDatabaseNames | AdminDbMgmtController.dbNameSearch | PASS | 호출 1회(성공 1) |
| admin / databases | `/api/admin/databases/drivers` | GET | (직접 호출) | AdminDbMgmtController.dbDriver | 미확인 | Frontend 미사용. 직접 호출은 500(필요한 파라미터를 알 수 없음) · 호출 1회(성공 0, 오류 응답 500×1) |
| admin / databases | `/api/admin/databases/jdbc-providers` | GET | admin/apis#fetchJdbcProviders | AdminDbMgmtController.jdbcProviderList | PASS | 호출 1회(성공 1) |
| admin / databases | `/api/admin/databases/connection-check` | POST | admin/apis#checkDatabaseConnection | AdminDbMgmtController.dbConnectionCheck | PASS | 수정함: 저장 전 새 연결에서 NPE(500) → 고른 드라이버로 확인. 재테스트 PASS · 호출 2회(성공 1, 오류 응답 1000×1) |
| admin / databases | `/api/admin/databases` | POST | admin/apis#saveDatabase | AdminDbMgmtController.dbSave | PASS(성공은 첫 실행에서 확인, 재실행은 만든 데이터를 재사용) | 수정함(2차): 비밀번호 확인 불일치 → 422 item `confirmPw`, 저장 안 됨 · 호출 3회(성공 0, 오류 응답 422×3) |
| admin / databases | `/api/admin/databases/{vconnid}` | PUT | admin/apis#saveDatabase | AdminDbMgmtController.dbUpdate | PASS | 호출 2회(성공 2) |
| admin / databases | `/api/admin/databases/{vconnid}` | GET | admin/apis#fetchDatabase | AdminDbMgmtController.dbDetail | PASS | 수정함(2차): 없는 id → 404 · 호출 7회(성공 5, 오류 응답 404×2) |
| admin / databases | `/api/admin/databases/{vconnid}` | DELETE | admin/apis#deleteDatabase | AdminDbMgmtController.dbDelete | PASS | 수정함(2차): 없는 id → 404 · 호출 3회(성공 1, 오류 응답 404×2) |
| admin / databases | `/api/admin/databases/{vconnid}/connection-close` | POST | admin/apis#closeDatabasePool | AdminDbMgmtController.dbConnectionClose | PASS | 호출 1회(성공 1) |
| admin / databases | `/api/admin/databases/{vconnid}/connection-reset` | POST | admin/apis#resetDatabasePool | AdminDbMgmtController.dbConnectionReset | PASS | 호출 2회(성공 2) |
| admin / databases | `/api/admin/databases/{vconnid}/copy` | POST | admin/apis#copyDatabase | AdminDbMgmtController.dbConnectionCopy | PASS | 호출 1회(성공 1) |
| admin / databases | `/api/admin/databases/{vconnid}/password-view` | POST | admin/apis#viewDatabasePassword | AdminDbMgmtController.dbPwView | PASS | 수정함(2차): 틀린 내 비밀번호 → 422 item `userPw`. 없는 DB → 404 · 호출 3회(성공 1, 오류 응답 422×2) |
| admin / ai | `/api/admin/ai/providers` | GET | admin/aiApis#fetchAiProviders | AiMgmtController.providerList | PASS | 호출 4회(성공 4) |
| admin / ai | `/api/admin/ai/providers/names` | GET | admin/aiApis#fetchAiProviderNames | AiMgmtController.providerNames | PASS | 호출 1회(성공 1) |
| admin / ai | `/api/admin/ai/providers/{providerId}` | GET | admin/aiApis#fetchAiProvider | AiMgmtController.providerDetail | PASS | 호출 2회(성공 1, 오류 응답 404×1) |
| admin / ai | `/api/admin/ai/providers` | POST | admin/aiApis#saveAiProvider | AiMgmtController.providerSave | PASS | 호출 4회(성공 2, 오류 응답 409×1 422×1) |
| admin / ai | `/api/admin/ai/providers/{providerId}` | DELETE | admin/aiApis#deleteAiProvider | AiMgmtController.providerDelete | PASS | 호출 2회(성공 1, 오류 응답 403×1) |
| admin / ai | `/api/admin/ai/models` | GET | admin/aiApis#fetchAiModels | AiMgmtController.modelList | PASS | 호출 3회(성공 3) |
| admin / ai | `/api/admin/ai/models/{modelId}` | GET | admin/aiApis#fetchAiModel | AiMgmtController.modelDetail | PASS | 호출 3회(성공 1, 오류 응답 404×2) |
| admin / ai | `/api/admin/ai/models` | POST | admin/aiApis#saveAiModel | AiMgmtController.modelSave | PASS | 호출 4회(성공 2, 오류 응답 422×2) |
| admin / ai | `/api/admin/ai/models/{modelId}` | DELETE | admin/aiApis#deleteAiModel | AiMgmtController.modelDelete | PASS | 호출 1회(성공 1) |
| admin / drivers | `/api/admin/drivers` | GET | admin/apis#fetchDrivers | DriverProvierMgmtController.list | PASS | 호출 5회(성공 5) |
| admin / drivers | `/api/admin/drivers/db-types` | GET | admin/apis#fetchDbTypes | DriverProvierMgmtController.dbTypeList | PASS | 호출 1회(성공 1) |
| admin / drivers | `/api/admin/drivers/driver-classes` | GET | admin/apis#fetchDriverClasses | DriverProvierMgmtController.driverList | PASS | 호출 3회(성공 3) |
| admin / drivers | `/api/admin/drivers/{driverProviderId}` | GET | admin/apis#fetchDriver | DriverProvierMgmtController.detail | PASS | 호출 5회(성공 4, 오류 응답 404×1) |
| admin / drivers | `/api/admin/drivers/check` | POST | admin/apis#checkDriver | DriverProvierMgmtController.driverCheck | PASS | 호출 2회(성공 1, 오류 응답 1000×1) |
| admin / drivers | `/api/admin/drivers` | POST | admin/apis#saveDriver | DriverProvierMgmtController.save | PASS | 수정함: 새 드라이버 저장이 500(빈 id 를 수정으로 처리) → 빈 id 는 새로 만들기. 재테스트 PASS · 호출 3회(성공 2, 오류 응답 422×1) |
| admin / drivers | `/api/admin/drivers/{driverProviderId}` | DELETE | admin/apis#deleteDriver | DriverProvierMgmtController.delete | PASS | 호출 1회(성공 1) |
| admin / error-logs | `/api/admin/error-logs` | GET | admin/apis#fetchErrorLogs | ErrorLogController.list | PASS | 호출 4회(성공 4) |
| admin / managers | `/api/admin/managers/candidates` | GET | admin/apis#fetchManagerCandidates | ManagerMgmtController.userList | PASS | 호출 1회(성공 1) |
| admin / managers | `/api/admin/managers` | GET | admin/apis#fetchManagers | ManagerMgmtController.managerlist | PASS | 호출 4회(성공 4) |
| admin / managers | `/api/admin/managers/{viewid}/role` | PUT | admin/apis#updateManagerRole | ManagerMgmtController.managerRoleMgmt | PASS | 수정함(2차): 없는 사용자 → 404 · 호출 7회(성공 5, 오류 응답 404×2) |
| admin / managers | `/api/admin/managers/databases/{vconnid}` | GET | admin/apis#fetchDbManagers | ManagerMgmtController.dbManagerList | PASS | 호출 4회(성공 4) |
| admin / managers | `/api/admin/managers/databases/{vconnid}` | PUT | admin/apis#updateDbManagers | ManagerMgmtController.dbManagerMapping | PASS | 호출 2회(성공 2) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/models` | GET | ai/aiSql#fetchAiModels | AiSqlController.models | PASS | 호출 1회(성공 1) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/sql/generate` | POST | ai/aiSql#requestAiSql | AiSqlController.generate | PASS | Provider 연결 실패는 resultCode 200 + resultStatus FAILED / failCode CONNECT(설계). 실제 AI 응답은 미확인 · 호출 4회(성공 4) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/sql/refine` | POST | ai/aiSql#requestAiSql | AiSqlController.refine | PASS | 위와 같음. 실제 AI 응답은 미확인 · 호출 1회(성공 1) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/sql/fix` | POST | ai/aiSql#requestAiSql | AiSqlController.fix | PASS | 위와 같음. 실제 AI 응답은 미확인 · 호출 1회(성공 1) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/messages` | GET | ai/aiSql#fetchAiMessages | AiSqlController.messages | PASS | 호출 5회(성공 5) |
| 작업 화면 / ai | `/api/databases/{conuid}/ai/messages` | DELETE | ai/aiSql#resetAiMessages | AiSqlController.reset | PASS | 호출 1회(성공 1) |
| 작업 화면 / 기본 | `/api/databases/{conuid}` | GET | (직접 호출) | DatabaseController.workspace | PASS | Frontend 미사용(화면은 /workspace) · 호출 1회(성공 1) |
| 작업 화면 / workspace | `/api/databases/{conuid}/workspace` | GET | workspace/apis#fetchWorkspace | DatabaseController.workspace | PASS | 호출 4회(성공 1, 오류 응답 401×1 403×1 2000×1) |
| 작업 화면 / service-menu | `/api/databases/{conuid}/service-menu` | GET | workspace/apis#fetchServiceMenu | DatabaseController.serviceMenu | PASS | 호출 1회(성공 1) |
| 작업 화면 / objects | `/api/databases/{conuid}/objects` | GET | workspace/apis#fetchObjects, apis/tools#fetchTablesWithColumns | DatabaseController.dbObjectList | PASS | 수정함(2차): 없는 객체 종류 → 422 item `objectType`(`/objects/metadata`, `/objects/ddl` 도 같음) · 호출 14회(성공 12, 오류 응답 422×2) |
| 작업 화면 / objects | `/api/databases/{conuid}/objects/metadata` | GET | workspace/apis#fetchObjectColumns | DatabaseController.dbObjectMetadataList | PASS | 호출 3회(성공 3) |
| 작업 화면 / objects | `/api/databases/{conuid}/objects/ddl` | GET | apis/tools#fetchObjectDdl | DatabaseController.createDDL | PASS | 호출 1회(성공 1) |
| 작업 화면 / info | `/api/databases/{conuid}/info` | GET | apis/tools#fetchDbInfo | DatabaseController.dbInfo | PASS | 호출 1회(성공 1) |
| 작업 화면 / tab | `/api/databases/{conuid}/tab` | PUT | main/apis#saveConnectionTab | DatabaseController.connTabInfo | PASS | 호출 6회(성공 5, 오류 응답 2000×1) |
| 작업 화면 / requests | `/api/databases/{conuid}/requests/cancel` | POST | - | DatabaseController.connectionCancel | 미테스트 | Frontend 미사용(화면은 sql/cancel 을 쓴다) |
| 작업 화면 / preferences | `/api/databases/{conuid}/preferences/{prefKey:.+}` | GET | apis/tools#fetchPreference | DatabasePreferencesController.preferences | PASS | 호출 11회(성공 10, 오류 응답 422×1) |
| 작업 화면 / preferences | `/api/databases/{conuid}/preferences/{prefKey:.+}` | PUT | apis/tools#savePreference | DatabasePreferencesController.save | PASS | 호출 3회(성공 2, 오류 응답 422×1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/gen/convert-table-ddl` | POST | apis/tools#convertTableDdl | DatabaseSourceGenerateController.convertTableDDL | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/gen/create-table-ddl` | POST | apis/tools#createTableDdl | DatabaseSourceGenerateController.createTableDDL | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/sql-template` | GET | (직접 호출) | DatabaseUtilsController.sqlTemplate | 미확인 | Frontend 미사용(옛 템플릿). 직접 호출은 500 · 호출 1회(성공 0, 오류 응답 500×1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/multi-db-sql-execute` | GET | apis/tools#fetchMultiDbInfo | DatabaseUtilsController.multiDbSqlExecute | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/table-ddl-convert` | GET | apis/tools#fetchDdlConvertInfo | DatabaseUtilsController.tableDDLConvert | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/table-column-search` | GET | apis/tools#fetchColumnSearchInfo | DatabaseUtilsController.tableColumnSearch | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/erd` | GET | apis/tools#fetchErdInfo | DatabaseUtilsController.erd | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/erd/relations` | GET | apis/tools#fetchErdRelations | DatabaseUtilsController.erdRelations | PASS | 호출 1회(성공 1) |
| 작업 화면 / utils | `/api/databases/{conuid}/utils/template-render` | POST | apis/tools#renderTemplate | DatabaseUtilsController.templateRender | PASS | 호출 2회(성공 1, 오류 응답 20004×1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/spec` | GET | apis/tools#fetchSpecInfo | ExportController.specMain | PASS | 호출 3회(성공 3) |
| 작업 화면 / export | `/api/databases/{conuid}/export/spec/tables` | GET | apis/tools#fetchExportTables | ExportController.tableList | PASS | 호출 2회(성공 2) |
| 작업 화면 / export | `/api/databases/{conuid}/export/spec/download` | POST | apis/tools#downloadSpec | ExportController.tableExport | PASS | 호출 1회(성공 1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/ddl` | GET | apis/tools#fetchDdlExportInfo | ExportController.ddlMain | PASS | 호출 1회(성공 1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/ddl/objects` | GET | apis/tools#fetchDdlObjects | ExportController.objInfo | PASS | 호출 1회(성공 1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/ddl/download` | POST | apis/tools#downloadDdl | ExportController.ddlExport | PASS | 호출 1회(성공 1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/table-data` | GET | apis/tools#fetchTableDataInfo | ExportController.tableDataExport | PASS | 호출 1회(성공 1) |
| 작업 화면 / export | `/api/databases/{conuid}/export/table-data/download` | POST | apis/tools#exportTableData, apis/tools#exportTableDataResult | ExportController.downloadTableData | PASS | 수정함(2차): 모든 테이블이 실패하면 오류(resultCode 50001 계열, HTTP 500 — 내려받기 오류의 기존 방식). 일부만 실패하면 파일 + `metadata.failedTables`, 화면은 경고로 알림 · 호출 8회(성공 6, 오류 응답 50003×2) |
| 작업 화면 / files | `/api/databases/{conuid}/files/upload` | POST | apis/tools#uploadImportFiles | FileImportExportController.upload | PASS | 수정함(2차): `fileExtensions` 에 없는 확장자 → 422 item `file` · 호출 4회(성공 2, 오류 응답 422×2) |
| 작업 화면 / files | `/api/databases/{conuid}/files/import` | POST | apis/tools#importFiles | FileImportExportController.fileImport | PASS | 호출 1회(성공 1) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/execute` | POST | workspace/apis#executeSql | SQLController.sqlExecute | PASS | 여러 문장은 첫 조회 결과에서 멈춤(기존 동작). 빈 SQL → 결과 0개 성공. 오류는 resultCode 10000 · 호출 19회(성공 16, 오류 응답 500×1 10000×2) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/explain` | POST | workspace/apis#explainSql | SQLController.sqlExplain | PASS | 호출 2회(성공 1, 오류 응답 10000×1) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/format` | POST | workspace/apis#formatSql | SQLController.sqlFormat | PASS | 호출 1회(성공 1) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/export` | POST | apis/tools#exportObjectData | SQLController.dataExport | PASS | 호출 5회(성공 5) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/grid-download` | POST | apis/tools#downloadGrid | SQLController.gridDownload | PASS | 호출 4회(성공 4) |
| 작업 화면 / sql | `/api/databases/{conuid}/sql/cancel` | POST | workspace/apis#cancelSql | SQLController.requestCancel | PASS | 호출 1회(성공 1) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files` | GET | workspace/sqlFileApis#fetchSqlFileList | SQLFileController.sqlList | PASS | 호출 4회(성공 4) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files` | POST | workspace/sqlFileApis#closeSqlTab, workspace/sqlFileApis#addSqlTab, workspace/sqlFileApis#saveSqlContent, workspace/sqlFileApis#createSqlFile, workspace/sqlFileApis#viewSqlTab, workspace/sqlFileApis#moveSqlTab, workspace/sqlFileApis#renameSqlFile | SQLFileController.saveSql | PASS | 수정함(2차): 이름 없는 새 파일 → 422 item `sqlTitle` · 호출 19회(성공 17, 오류 응답 422×2) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files/save-all` | POST | workspace/sqlFileApis#saveAllSqlContent | SQLFileController.saveAllSql | PASS | 호출 1회(성공 1) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files/tabs` | GET | workspace/sqlFileApis#fetchSqlFileTabs | SQLFileController.sqlFileTab | PASS | 호출 6회(성공 6) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files/{sqlId}` | GET | workspace/sqlFileApis#fetchSqlFileDetail | SQLFileController.sqlFileDetailInfo | PASS | 호출 5회(성공 5) |
| 작업 화면 / sql-files | `/api/databases/{conuid}/sql-files/{sqlId}` | DELETE | workspace/sqlFileApis#deleteSqlFile | SQLFileController.delSqlSaveInfo | PASS | 호출 1회(성공 1) |
| guest / qna | `/api/guest/qna` | GET | qna/apis#fetchQnaList | GuestController.qnalist | PASS | 호출 6회(성공 4, 오류 응답 401×1 403×1) |
| guest / qna | `/api/guest/qna` | POST | qna/apis#createQna | GuestController.qna | PASS | 호출 1회(성공 1) |
| guest / qna | `/api/guest/qna/{qnaid}` | PUT | qna/apis#updateQna | GuestController.qnaUpdate | PASS | 호출 2회(성공 1, 오류 응답 403×1) |
| guest / qna | `/api/guest/qna/{qnaid}` | DELETE | qna/apis#deleteQna | GuestController.qnaDelete | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles` | GET | board/apis#BoardApi(manager)#list | BoardMgmtController.list | PASS | 호출 5회(성공 4, 오류 응답 21001×1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles` | POST | board/apis#BoardApi(manager)#save | BoardMgmtController.save | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}` | POST | board/apis#BoardApi(manager)#save | BoardMgmtController.update | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}` | GET | board/apis#BoardApi(manager)#detail | BoardMgmtController.view | PASS | 호출 2회(성공 2) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}/contents` | GET | (직접 호출) | BoardMgmtController.contents | PASS | Frontend 미사용(상세 API 의 contents 를 쓴다) · 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}` | DELETE | board/apis#BoardApi(manager)#remove | BoardMgmtController.delete | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}/comments` | GET | board/apis#BoardApi(manager)#comments | BoardMgmtController.commentList | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}/comments` | POST | board/apis#BoardApi(manager)#saveComment | BoardMgmtController.commentSave | PASS | 호출 2회(성공 2) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}/comments/{commentId}` | DELETE | board/apis#BoardApi(manager)#removeComment | BoardMgmtController.commentDelete | PASS | 호출 1회(성공 1) |
| manager / boards | `/api/manager/boards/{boardCode}/articles/{articleId}/files/{fileId}` | GET | (직접 호출) | BoardMgmtController.fileDownload | PASS | 호출 1회(성공 1) |
| manager / data-backups | `/api/manager/data-backups` | GET | manager/apis#fetchJobs | DataBackupMgmtController.list | PASS | 호출 4회(성공 4) |
| manager / data-backups | `/api/manager/data-backups/objects` | GET | manager/apis#fetchBackupTables | DataBackupMgmtController.dataObjectList | PASS | 호출 1회(성공 1) |
| manager / data-backups | `/api/manager/data-backups/schemas` | GET | manager/apis#fetchBackupSchemas | DataBackupMgmtController.schemaList | PASS | 호출 1회(성공 1) |
| manager / data-backups | `/api/manager/data-backups` | POST | manager/apis#saveJob | DataBackupMgmtController.save | PASS | 호출 3회(성공 1, 오류 응답 422×1 500×1) |
| manager / diff | `/api/manager/diff/object-types` | GET | manager/apis#fetchObjectTypes | DbDiffController.objectType | PASS | 호출 1회(성공 1) |
| manager / db-groups | `/api/manager/db-groups` | GET | manager/apis#fetchDbGroups | DbGroupController.list | PASS | 호출 4회(성공 4) |
| manager / db-groups | `/api/manager/db-groups` | POST | manager/apis#saveDbGroup | DbGroupController.save | PASS | 호출 3회(성공 1, 오류 응답 422×2) |
| manager / db-groups | `/api/manager/db-groups/{groupId}` | PUT | manager/apis#saveDbGroup | DbGroupController.update | PASS | 호출 1회(성공 1) |
| manager / db-groups | `/api/manager/db-groups/{groupId}` | DELETE | manager/apis#deleteDbGroup | DbGroupController.delete | PASS | 호출 2회(성공 1, 오류 응답 404×1) |
| manager / db-groups | `/api/manager/db-groups/{groupId}/databases` | GET | manager/apis#updateGroupDatabases, manager/apis#fetchGroupDatabases | DbGroupController.dbGroupMappingList | PASS | 호출 4회(성공 4) |
| manager / db-groups | `/api/manager/db-groups/{groupId}/databases` | PUT | manager/apis#updateGroupDatabases | DbGroupController.groupDbMapping | PASS | 호출 3회(성공 3) |
| manager / db-groups | `/api/manager/db-groups/{groupId}/users` | GET | manager/apis#updateGroupUsers, manager/apis#fetchGroupUsers | DbGroupController.dbGroupUserMappingList | PASS | 호출 6회(성공 6) |
| manager / db-groups | `/api/manager/db-groups/{groupId}/users` | PUT | manager/apis#updateGroupUsers | DbGroupController.dbGroupUserMapping | PASS | 호출 4회(성공 4) |
| manager / ddl-backups | `/api/manager/ddl-backups` | GET | manager/apis#fetchJobs | DDLBackupMgmtController.list | PASS | 호출 5회(성공 5) |
| manager / ddl-backups | `/api/manager/ddl-backups/objects` | GET | manager/apis#fetchObjectTypes | DDLBackupMgmtController.dataObjectList | PASS | 호출 1회(성공 1) |
| manager / ddl-backups | `/api/manager/ddl-backups` | POST | manager/apis#saveJob | DDLBackupMgmtController.save | PASS | 호출 2회(성공 2) |
| manager / glossary | `/api/manager/glossary` | GET | manager/apis#fetchGlossary | GlossaryController.list | PASS | 호출 4회(성공 4) |
| manager / glossary | `/api/manager/glossary` | POST | manager/apis#saveGlossary | GlossaryController.save | PASS | 호출 2회(성공 1, 오류 응답 422×1) |
| manager / glossary | `/api/manager/glossary/{wordIdx}` | PUT | manager/apis#saveGlossary | GlossaryController.update | PASS | 호출 1회(성공 1) |
| manager / glossary | `/api/manager/glossary/{wordIdx}` | DELETE | manager/apis#deleteGlossary | GlossaryController.delete | PASS | 수정함(2차): 없는 번호 → 404 · 호출 3회(성공 1, 오류 응답 404×2) |
| manager / common | `/api/manager/common/databases` | GET | manager/apis#fetchManagedDatabases | ManagerCommonController.dbList | PASS | 호출 1회(성공 1) |
| manager / common | `/api/manager/common/database-options` | GET | manager/apis#fetchDatabaseOptions | ManagerCommonController.dbOptions | PASS | 호출 1회(성공 1) |
| manager / common | `/api/manager/common/users` | GET | manager/apis#fetchCommonUsers | ManagerCommonController.userList | PASS | 호출 1회(성공 1) |
| manager / common | `/api/manager/common/objects/metadata` | GET | manager/apis#fetchObjectMetadata | ManagerCommonController.objectMetaList | PASS | 수정함(2차): 없는 객체 종류 → 422 item `objectType` · 호출 3회(성공 2, 오류 응답 422×1) |
| manager / common | `/api/manager/common/objects` | GET | manager/apis#fetchObjects | ManagerCommonController.objectList | PASS | 없는 DB → 403(정상). 수정함(2차): 없는 객체 종류 → 422 item `objectType` · 호출 4회(성공 1, 오류 응답 403×1 422×2) |
| manager / qna | `/api/manager/qna` | GET | manager/apis#fetchQnaList | QnaController.qnaMgmtList | PASS | 호출 5회(성공 5) |
| manager / qna | `/api/manager/qna/{qnaid}/answer` | PUT | manager/apis#answerQna | QnaController.qnaUpdate | PASS | 수정함(2차): 빈 답변 → 422 item `answer`, 없는 질문 → 404 · 호출 5회(성공 1, 오류 응답 404×2 422×2) |
| manager / jobs | `/api/manager/jobs/cron-preview` | GET | manager/apis#fetchCronPreview | SchedulerMgmtController.cronPreview | PASS | 호출 2회(성공 2) |
| manager / jobs | `/api/manager/jobs/{jobUid}` | GET | manager/apis#fetchJobDetail | SchedulerMgmtController.detail | PASS | 수정함: Task Job 403(1차). 수정함(2차): 없는 스케줄 → 404(trigger 없는 스케줄의 빈 상세는 기존대로) · 호출 4회(성공 3, 오류 응답 404×1) |
| manager / jobs | `/api/manager/jobs/{jobUid}` | DELETE | manager/apis#deleteJob | SchedulerMgmtController.delete | PASS | 수정함: 위와 같은 403(Task Job). 재테스트 PASS · 호출 3회(성공 3) |
| manager / jobs | `/api/manager/jobs/{jobUid}/control` | POST | manager/apis#controlJob | SchedulerMgmtController.jobCtrl | PASS | 수정함(2차): RUN 인데 스케줄러에 Job 이 없으면 NPE 500 → 404 + 안내. 이번 기동에서 저장한 스케줄의 RUN 은 성공, 실행 이력 생성 확인. 틀린 mode → 422 · 호출 9회(성공 7, 오류 응답 404×2) |
| manager / jobs | `/api/manager/jobs/{jobUid}/history` | GET | manager/apis#fetchJobHistory | SchedulerMgmtController.history | PASS | 수정함: 위와 같은 403(Task Job). 재테스트 PASS · 호출 11회(성공 11) |
| manager / stats | `/api/manager/stats/default-period` | GET | manager/apis#fetchStatsPeriod | SqlStatsController.defaultPeriod | PASS | 호출 2회(성공 2) |
| manager / stats | `/api/manager/stats/date` | GET | manager/apis#fetchDateStats | SqlStatsController.dbSqlDateStats | PASS | 수정함(2차): 날짜 형식 오류 → 422(`/day`, `/user-rank` 도 같음) · 호출 4회(성공 2, 오류 응답 422×2) |
| manager / stats | `/api/manager/stats/day` | GET | manager/apis#fetchDayStats | SqlStatsController.dbSqlDayStats | PASS | 호출 1회(성공 1) |
| manager / stats | `/api/manager/stats/user-rank` | GET | manager/apis#fetchUserRank | SqlStatsController.dbSqlDayUserRank | PASS | 호출 2회(성공 2) |
| manager / stats | `/api/manager/stats/logs` | GET | manager/apis#fetchSqlLogs | SqlStatsController.findSqlLog | PASS | 호출 1회(성공 1) |
| manager / stats | `/api/manager/stats/executing` | GET | manager/apis#fetchExecuting | SqlStatsController.allExecuteStatements | PASS | 호출 1회(성공 1) |
| manager / stats | `/api/manager/stats/executing/cancel` | POST | manager/apis#cancelExecuting | SqlStatsController.requestCancel | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/data-migration/options` | GET | manager/apis#fetchMigOptions | TaskDataMigMgmtController.options | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/data-migration` | GET | manager/apis#fetchTasks | TaskDataMigMgmtController.list | PASS | 호출 5회(성공 5) |
| manager / tasks | `/api/manager/tasks/data-migration` | POST | manager/apis#saveTask | TaskDataMigMgmtController.save | PASS | 수정함(2차): INSERT_UPDATE 에 행 키가 없으면 422 item `tableRowKey`. 화면 검증도 추가 · 호출 2회(성공 1, 오류 응답 422×1) |
| manager / tasks | `/api/manager/tasks/data-migration/{taskId}` | DELETE | manager/apis#deleteTask | TaskDataMigMgmtController.remove | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/data-migration/{taskId}/copy` | POST | manager/apis#copyTask | TaskDataMigMgmtController.copy | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/data-migration/{taskId}/execute` | POST | manager/apis#executeTask | TaskDataMigMgmtController.execute | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/data-migration/{taskId}/history` | GET | manager/apis#fetchTaskHistory | TaskDataMigMgmtController.history | PASS | 호출 1회(성공 1) |
| manager / task-jobs | `/api/manager/task-jobs` | GET | manager/apis#fetchJobs | TaskJobMgmtController.list | PASS | 호출 4회(성공 4) |
| manager / task-jobs | `/api/manager/task-jobs` | POST | manager/apis#saveJob | TaskJobMgmtController.save | PASS | 호출 1회(성공 1) |
| manager / task-jobs | `/api/manager/task-jobs/tasks` | GET | manager/apis#fetchJobTasks | TaskJobMgmtController.taskList | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/sql` | GET | manager/apis#fetchTasks | TaskSqlMgmtController.list | PASS | 호출 5회(성공 5) |
| manager / tasks | `/api/manager/tasks/sql` | POST | manager/apis#saveTask | TaskSqlMgmtController.save | PASS | 호출 2회(성공 1, 오류 응답 422×1) |
| manager / tasks | `/api/manager/tasks/sql/{taskId}` | DELETE | manager/apis#deleteTask | TaskSqlMgmtController.remove | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/sql/{taskId}/copy` | POST | manager/apis#copyTask | TaskSqlMgmtController.copy | PASS | 호출 1회(성공 1) |
| manager / tasks | `/api/manager/tasks/sql/{taskId}/execute` | POST | manager/apis#executeTask | TaskSqlMgmtController.execute | PASS | 호출 2회(성공 1, 오류 응답 23000×1) |
| manager / tasks | `/api/manager/tasks/sql/{taskId}/history` | GET | manager/apis#fetchTaskHistory | TaskSqlMgmtController.history | PASS | 호출 2회(성공 2) |
| manager / users | `/api/manager/users` | GET | manager/apis#fetchUsers | UserMgmtController.userList | PASS | 호출 10회(성공 7, 오류 응답 401×1 403×2) |
| manager / users | `/api/manager/users/accept` | PUT | manager/apis#acceptUsers | UserMgmtController.updAcceptYn | PASS | 호출 1회(성공 1) |
| manager / users | `/api/manager/users/{viewid}` | GET | manager/apis#fetchUserDetail | UserMgmtController.userDetail | PASS | 수정함(2차): 없는 사용자 → 404 · 호출 8회(성공 6, 오류 응답 404×2) |
| manager / users | `/api/manager/users/{viewid}/block` | PUT | manager/apis#blockUser | UserMgmtController.blockYn | PASS | 수정함(2차): 없는 사용자 → 404 · 호출 5회(성공 3, 오류 응답 404×2) |
| manager / users | `/api/manager/users/{viewid}/password-reset` | POST | manager/apis#resetUserPassword | UserMgmtController.initPassword | PASS | 호출 1회(성공 1) |
| manager / users | `/api/manager/users/{viewid}/db-block` | PUT | manager/apis#blockUserDatabase | UserMgmtController.userDbBlock | PASS | 호출 2회(성공 2) |
| manager / users | `/api/manager/users/{viewid}/db-groups/{groupId}` | DELETE | manager/apis#removeUserGroup | UserMgmtController.removeDbGroup | PASS | 호출 1회(성공 1) |
| 작업 화면 / plugins | `/api/databases/{conuid}/plugins/glossary` | GET | apis/tools#searchGlossary | PluginController.glossarySearch | PASS | 수정함(2차): page / pageSize 대로 자르고 pagination 포함 · 호출 2회(성공 2) |
| 작업 화면 / plugins | `/api/databases/{conuid}/plugins/history` | GET | apis/tools#searchSqlHistory | PluginController.historySearch | PASS | 호출 1회(성공 1) |
| setup | `/api/setup` | GET | setup/apis#checkRestart | AppSetupController.setupInfo | PASS(실제 구현 기준) | 설치가 끝난 서버에서는 401(실제 구현). 설치 전 응답은 최초 실행 때 확인 · 호출 1회(성공 0, 오류 응답 401×1) |
| setup / install | `/api/setup/install/progress` | GET | - | AppSetupController.installProgress | 미테스트(최초 실행 때 PASS) | 최초 1회 실행 때 PASS. 최종 재실행에서 제외 |
| setup / install | `/api/setup/install` | POST | - | AppSetupController.install | 미테스트(최초 실행 때 PASS) | 최초 1회 실행 때 PASS(이 서버를 이 API 로 설치). 설치 후에는 다시 부를 수 없어 최종 재실행에서 제외 |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles` | GET | board/apis#BoardApi(databases)#list | BoardController.list | PASS | 호출 6회(성공 6) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles` | POST | board/apis#BoardApi(databases)#save | BoardController.save | PASS | 호출 2회(성공 1, 오류 응답 422×1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}` | POST | board/apis#BoardApi(databases)#save | BoardController.update | PASS | 호출 1회(성공 1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}` | GET | board/apis#BoardApi(databases)#detail | BoardController.view | PASS | 호출 4회(성공 3, 오류 응답 21000×1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}/contents` | GET | (직접 호출) | BoardController.contents | PASS | Frontend 미사용 · 호출 1회(성공 1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}` | DELETE | board/apis#BoardApi(databases)#remove | BoardController.delete | PASS | 호출 1회(성공 1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}/comments` | GET | board/apis#BoardApi(databases)#comments | BoardController.commentList | PASS | 호출 4회(성공 4) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}/comments` | POST | board/apis#BoardApi(databases)#saveComment | BoardController.commentSave | PASS | 호출 4회(성공 4) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}/comments/{commentId}` | DELETE | board/apis#BoardApi(databases)#removeComment | BoardController.commentDelete | PASS | 호출 1회(성공 1) |
| 작업 화면 / board | `/api/databases/{conuid}/board/articles/{articleId}/files/{fileId}` | GET | (직접 호출) | BoardController.fileDownload | PASS | 호출 1회(성공 1) |
| user / batch-histories | `/api/user/batch-histories/{histSeq}` | GET | preferences/apis#fetchBatchHistory | DetailViewController.batchHistoryDetail | PASS | 수정함(2차): 없는 번호 → 404(core NotFoundException 공통 처리) · 호출 3회(성공 1, 오류 응답 404×2) |
| join | `/api/join` | POST | join/apis#join | JoinController.insertUserInfo | PASS(성공은 첫 실행에서 확인, 재실행은 만든 데이터를 재사용) | 수정함(2차): 이메일 중복 → 409 + item `uemail`(아이디는 `uid`). 화면도 이메일 칸에 표시 · 호출 9회(성공 0, 오류 응답 401×1 409×4 422×4) |
| join / id-check | `/api/join/id-check` | GET | join/apis#countUid | JoinController.idCheck | PASS | 호출 9회(성공 9) |
| join / email-check | `/api/join/email-check` | GET | join/apis#countEmail | JoinController.emailCheck | PASS | 호출 4회(성공 4) |
| user / connections | `/api/user/connections` | GET | main/apis#fetchConnections | UserMainController.connections | PASS | 호출 8회(성공 6, 오류 응답 401×1 403×1) |
| user / connection-tabs | `/api/user/connection-tabs` | GET | main/apis#fetchConnectionTabs | UserMainController.connectionTabs | PASS | 호출 3회(성공 3) |
| user / users | `/api/user/users` | GET | notes/apis#searchRecipients | UserMainController.searchUserList | PASS | 호출 2회(성공 2) |
| user / notes | `/api/user/notes` | POST | notes/apis#sendNote | UserNoteController.sendNote | PASS | 호출 3회(성공 2, 오류 응답 422×1) |
| user / notes | `/api/user/notes/resend` | POST | preferences/apis#replyNote | UserNoteController.resendNote | PASS | 호출 1회(성공 1) |
| user / notes | `/api/user/notes` | GET | preferences/apis#fetchNotes | UserNoteController.list | PASS | 호출 5회(성공 5) |
| user / notes | `/api/user/notes/messages` | GET | notes/apis#fetchNewNotes | UserNoteController.message | PASS | 호출 2회(성공 2) |
| user / notes | `/api/user/notes/{noteId}/view` | PUT | preferences/apis#markNoteViewed | UserNoteController.updMsgViewDt | PASS | 호출 1회(성공 1) |
| user / notes | `/api/user/notes/{noteId}/replies` | GET | preferences/apis#fetchNoteReplies | UserNoteController.msgReplyList | PASS | 호출 2회(성공 1, 오류 응답 404×1) |
| user / notes | `/api/user/notes` | DELETE | preferences/apis#deleteNotes | UserNoteController.deleteMsg | PASS | 호출 1회(성공 1) |
| user / profile | `/api/user/profile` | GET | preferences/apis#fetchProfile | UserPreferencesController.profile | PASS | 호출 2회(성공 2) |
| user / profile | `/api/user/profile` | PUT | preferences/apis#saveProfile | UserPreferencesController.userInfoSave | PASS | 호출 3회(성공 1, 오류 응답 422×2) |
| user / password | `/api/user/password` | PUT | preferences/apis#changePassword | UserPreferencesController.passwordSave | PASS | 호출 4회(성공 1, 오류 응답 422×2 50001×1) |
| user / preferences | `/api/user/preferences/databases` | GET | preferences/apis#fetchDatabases | UserPreferencesController.databases | PASS | 호출 1회(성공 1) |
| user / qna | `/api/user/qna` | GET | qna/apis#fetchQnaList | UserPreferencesController.qnalist | PASS | 호출 8회(성공 7, 오류 응답 403×1) |
| user / qna | `/api/user/qna` | POST | qna/apis#createQna | UserPreferencesController.insQna | PASS | 호출 2회(성공 1, 오류 응답 422×1) |
| user / qna | `/api/user/qna/{qnaid}` | PUT | qna/apis#updateQna | UserPreferencesController.qnaUpdate | PASS | 호출 2회(성공 1, 오류 응답 404×1) |
| user / qna | `/api/user/qna/{qnaid}` | DELETE | qna/apis#deleteQna | UserPreferencesController.qnaDelete | PASS | 호출 1회(성공 1) |
| user / files | `/api/user/files` | GET | preferences/apis#fetchUserFiles | UserPreferencesFileController.fileList | PASS | 호출 4회(성공 4) |
| user / files | `/api/user/files/{fileId}` | GET | preferences/apis#fetchUserFileDetail | UserPreferencesFileController.detail | PASS | 수정함(2차): 엑셀(xlsx / xls)은 내용 대신 `binary: true`. 화면은 "미리 볼 수 없는 파일" 안내 · 호출 14회(성공 13, 오류 응답 404×1) |
| user / files | `/api/user/files/{fileId}/zip-entry` | GET | preferences/apis#fetchZipEntry | UserPreferencesFileController.zipFileDetail | PASS | 호출 1회(성공 1) |
| user / files | `/api/user/files` | DELETE | preferences/apis#deleteUserFiles | UserPreferencesFileController.delete | PASS | 호출 1회(성공 1) |
| user / sql-files | `/api/user/sql-files` | GET | preferences/apis#fetchSqlFiles | UserPreferencesSqlFileController.list | PASS | 호출 3회(성공 3) |
| user / sql-files | `/api/user/sql-files/{sqlId}` | GET | preferences/apis#fetchSqlFile | UserPreferencesSqlFileController.detail | PASS | 호출 2회(성공 1, 오류 응답 50005×1) |
| user / sql-files | `/api/user/sql-files` | DELETE | preferences/apis#deleteSqlFiles | UserPreferencesSqlFileController.delete | PASS | 호출 1회(성공 1) |
| auth / me | `/api/auth/me` | GET | login/apis#fetchMe | AuthApiController.me | PASS | 호출 21회(성공 7, 오류 응답 401×14) |
| auth / password | `/api/auth/password/reset-mode` | GET | password/apis#fetchResetMode | AuthApiController.resetMode | PASS | 호출 1회(성공 1) |
| auth / password | `/api/auth/password/reset-mail` | POST | password/apis#sendResetMail | AuthApiController.lostPassword | PASS(실제 구현 기준) | 초기화 방식이 MANAGER 인 설정이라 403(실제 구현). 메일 발송은 미확인 · 호출 1회(성공 0, 오류 응답 403×1) |
| auth / password | `/api/auth/password/token-check` | GET | password/apis#checkResetToken | AuthApiController.tokenCheck | PASS | 호출 1회(성공 1) |
| auth / password | `/api/auth/password/reset` | POST | password/apis#resetPassword | AuthApiController.resetPassword | PASS | 호출 2회(성공 2) |
| files / text-download | `/api/files/text-download` | POST | - | DownloadController.gridDownload | 미테스트 | Frontend 미사용 |
| files / images | `/api/files/images/{fileId}` | GET | (직접 호출) | DownloadController.imgView | 미확인 | Frontend 미사용. 없는 파일 → HTTP 404 만 확인 · 호출 1회(성공 0, 오류 응답 404×1) |
| files / {fileId} | `/api/files/{fileId}/download` | GET | (직접 호출) | FileDownloadController.fileDownload | PASS | 호출 2회(성공 2) |
| files / download | `/api/files/download` | GET | (직접 호출) | FileDownloadController.contFileDownload | 미확인 | Frontend 미사용(옛 주소). 없는 파일 → 404 만 확인 · 호출 1회(성공 0, 오류 응답 404×1) |
| admin / driver-files | `/api/admin/driver-files/{fileId}/download` | GET | (직접 호출) | FileDownloadController.driverFileDownload | PASS | 호출 2회(성공 2) |
| manager / backup-files | `/api/manager/backup-files/{histSeq}/download` | GET | (직접 호출) | FileDownloadController.backupFileDownload | PASS | 호출 1회(성공 1) |
| files | `/api/files` | POST | - | FileUploadController.fileUploads | 미테스트 | Frontend 미사용 |
| files / images | `/api/files/images` | POST | - | FileUploadController.imgFileUpload | 미테스트 | Frontend 미사용 |
| progress / {progressUid} | `/api/progress/{progressUid}` | GET | (직접 호출) | ProgressInfoController.progress | PASS | Frontend 미사용 · 호출 1회(성공 1) |
