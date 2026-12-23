# 개선 계획

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

운영 소스는 이번 작업에서 고치지 않았다. 아래는 수정 작업자가 바로 시작할 수 있게 정리한 순서다.

## 수정 순서

1. **SEC-001 + SEC-002 + SEC-014** (업로드): 구분별 역할 · 확장자 · 크기 표를 `UploadFileType` 에 두고 `FileUploadController` 진입에서 검사. 회귀: 게시판 첨부, 이미지, 가져오기, 드라이버 등록.
2. **SEC-007** (로그 마스킹)과 **DEP-003** (의존성 검사 실행): 다른 수정과 독립.
3. **SEC-003 + SEC-004** (로그인 · 재설정): 실패 횟수 저장에 컬럼 또는 테이블이 필요하다(DB 변경 — 승인 필요).
4. **SEC-005**: `ManagerDbAccessService` 에 이력 검사 메서드 추가. 회귀: 백업 이력 화면의 다운로드.
5. P2: BUG-001, BUG-006, SEC-006, SEC-008, SEC-009, SEC-010, DB-001, DEP-001.
6. P3: 나머지.

## 문제별

### P0

해당 없음.

### P1

| ID | 수정 대상 | 수정 내용 | 난이도 | DB 변경 | 회귀 확인 |
|---|---|---|---|---|---|
| SEC-001 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/fileupload/FileUploadController.java | ① `div` 별 허용 역할 표를 서버에 둔다(jdbcDriver 는 ADMIN, board 는 해당 게시판 권한자 등). ② 구분별 허용 확장자 화이트리스트와 최대 크기. ③ 이미 있는 파일은 덮어쓰지 않거나 새 이름으로 저장. ④ `fileContId` 는 서버가 만든 값만 허용(형식 검사). | MEDIUM | 없음 | POST /api/files?div=&fileContId= |
| SEC-002 | backend/varsql-web/src/main/resources/application.properties | 전역 기본 상한(예: 100MB)을 두고, 가져오기처럼 큰 파일이 필요한 경로만 별도 상한을 둔다. 사용자 / DB 별 저장 용량 한도도 검토. | LOW | 없음 | 모든 multipart / form POST |
| SEC-003 | backend/varsql-web/src/main/java/com/varsql/web/security/VarsqlAuthenticationProvider.java | 계정별 · IP 별 실패 횟수 기록 후 일정 횟수 초과 시 지연 또는 일시 잠금, 잠금 해제 절차(관리자 / 시간 경과), 실패 로그. | MEDIUM | 필요 | POST /login_check |
| SEC-004 | backend/varsql-web/src/main/java/com/varsql/web/common/service/UserCommonService.java (64-148) | ① 결과와 무관하게 같은 응답. ② 계정 / IP 별 요청 제한. ③ 토큰을 로그에 남기지 않음. ④ tokenType = RESET_PASSWORD 확인. ⑤ 가입과 같은 비밀번호 정책 적용. ⑥ 재설정 시 remember-me 토큰 삭제. | LOW | 없음 | POST /api/auth/password/reset-mail, GET /api/auth/password/token-check, POST /api/auth/password/reset |
| SEC-005 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/FileDownloadController.java | 이력 → Job → vconnid 를 구해 `ManagerDbAccessService.checkVconnids` 로 확인. 파일 경로가 백업 루트 아래인지도 검사. | LOW | 없음 | GET /api/manager/backup-files/{histSeq}/download |
| SEC-007 | backend/varsql-web/src/main/java/com/varsql/web/exception/handler/GlobalExceptionHandler.java (367 부근) | 비밀 필드 이름(upw, vpw, apiKey, password, token …)을 가리는 마스킹 함수를 거쳐 기록. 운영 기본 수준은 info, SQL 본문은 별도 감사 로그로. | LOW | 없음 | 예외가 나는 모든 요청 |
| DEP-003 | backend/gradle/libs.versions.toml | 도구 설치 또는 외부 조회 승인 후 재검사. | LOW | 없음 | - |

### P2

| ID | 수정 대상 | 수정 내용 | 난이도 | DB 변경 | 회귀 확인 |
|---|---|---|---|---|---|
| SEC-006 | backend/varsql-web/src/main/java/com/varsql/web/configuration/websocket/WebSocketBrokerConfig.java (84-86) | 허용 출처를 서비스 주소로 제한하고, CSRF 채널 인터셉터를 기본 구현으로 되돌린 뒤 화면이 CONNECT 헤더에 토큰을 싣게 한다. | MEDIUM | 없음 | /ws/** (SockJS / STOMP) |
| SEC-008 | backend/varsql-core/src/main/java/com/varsql/core/configuration/Configuration.java (399-401) | 기본값을 없애고 키가 없으면 기동을 막는다. 키는 환경 변수 / 별도 파일로 분리하고 교체 절차(재암호화)를 둔다. | MEDIUM | 없음 | - |
| SEC-009 | backend/varsql-web/src/main/java/com/varsql/web/app/database/service/SQLServiceImpl.java (150-260) | ① 접속 계정은 최소 권한으로(운영 지침). ② 접속 정보에 "읽기 전용" / 허용 명령 종류 설정을 두고 파싱 결과로 차단(보조 통제). ③ 실행 시간 제한과 감사 로그. | HIGH | 없음 | POST /api/databases/{conuid}/sql/execute 외 |
| SEC-010 | backend/varsql-web/src/main/java/com/varsql/web/app/ai/sql/AiSqlService.java | 사용자 / 일 단위 호출 · 토큰 한도, 관리자용 사용량 화면, DB 별 "AI 전송 허용" 설정과 고지 문구. | MEDIUM | 사용량 기록 시 필요 | POST /api/databases/{conuid}/ai/sql/{generate,refine,fix} |
| BUG-001 | backend/varsql-core/src/main/java/com/varsql/core/sql/beans/ExecuteStatementInfo.java (48-52) | `JdbcUtils.NETWORK_TIMEOUT_EXECUTOR` 처럼 데몬 스레드 공용 실행기를 쓰거나 `Runnable::run` 으로 바로 실행. | LOW | 없음 | POST /api/databases/{conuid}/sql/cancel 등 |
| BUG-006 | backend/varsql-web/src/main/java/com/varsql/web/app/manager/service/SchedulerMgmtServiceImpl.java (validateSave) | 저장 전 각 필드의 숫자 범위를 직접 검사하고, 최소 실행 간격을 둔다. | LOW | 없음 | POST /api/manager/{data-backups,ddl-backups,task-jobs} |
| DB-001 | backend/varsql-core/src/main/resources/config/db/** | 이력 / 통계 / 로그 테이블부터 조회 조건(vconnid, viewid, 일자)에 맞춘 인덱스 추가, 삭제 시 하위 데이터 정리 규칙 점검. | MEDIUM | 필요 | - |
| DEP-001 | backend/gradle/libs.versions.toml | 공식 권고 확인 후 유지보수되는 계열(OpenFeign querydsl)로 이전 검토. | MEDIUM | 없음 | - |

### P3

| ID | 수정 대상 | 수정 내용 | 난이도 | DB 변경 | 회귀 확인 |
|---|---|---|---|---|---|
| SEC-011 | backend/varsql-web/src/main/java/com/varsql/web/configuration/SecurityConfigurer.java (109-111 | POST + CSRF 토큰으로 변경(화면은 이미 API 호출 방식). | LOW | 없음 | GET /logout |
| SEC-012 | backend/varsql-web/src/main/java/com/varsql/web/configuration/SecurityConfigurer.java (161-163) | HTTPS 운영용 프로필에서 HSTS, cookie.secure=true, same-site=lax 를 켠다. | LOW | 없음 | 전체 |
| SEC-013 | backend/varsql-web/src/main/java/com/varsql/web/app/setup/controller/AppSetupController.java | 설치 전에는 로컬 접속만 허용하거나, 기동 로그에 찍은 1회용 설치 토큰을 요구. | LOW | 없음 | POST /api/setup/install |
| SEC-014 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/fileupload/FileUploadController.java | 확장자 + 매직 넘버로 이미지 여부 확인, 크기 상한. | LOW | 없음 | POST /api/files/images, GET /api/files/images/{fileId} |
| SEC-015 | backend/varsql-web/src/main/resources/data.sql | 쓰지 않으면 삭제. | LOW | 없음 | - |
| SEC-016 | backend/varsql-core/src/main/resources/db/**/*.xml | 객체 이름은 식별자 검증(허용 문자) 후 인용. | MEDIUM | 없음 | /api/databases/{conuid}/objects, DDL 생성 등 |
| BUG-002 | backend/varsql-web/src/main/java/com/varsql/web/app/manager/service/UserMgmtServiceImpl.java (updateBlockYn) | `checkModifiableTargets` 를 써서 403. | LOW | 없음 | PUT /api/manager/users/{viewid}/block |
| BUG-003 | backend/varsql-core/src/main/java/com/varsql/core/configuration/VarsqlPluginConfig.java | 최소한 debug 로그를 남기고, 콘솔 출력은 로거로. | LOW | 없음 | - |
| BUG-004 | backend/varsql-web/src/main/java/com/varsql/web/app/user/service/UserPreferencesServiceFileImpl.java (122 | 두 분기 모두 `getFileInfoToFile` 사용. | LOW | 없음 | GET /api/user/files/{fileId} |
| BUG-005 | frontend/tests/setup/setup-page.test.tsx | 고정 시간 대기 대신 조건 대기, 해당 테스트의 제한 시간 조정. | LOW | 없음 | - |
| DB-002 | backend/varsql-core/src/main/resources/config/hibernate.properties | 기본 false, 개발 프로필에서만 켠다. | LOW | 없음 | - |
| PERF-001 | backend/varsql-web/src/main/java/com/varsql/web/util/VarsqlUtils.java (197-208) | 서버에서 pageSize 상한(예: 1000) 적용. | LOW | 없음 | 목록 API 전반 |
| DEP-002 | backend/varsql-core/build.gradle (45) | 의존성 제거 후 빌드 · 테스트. | LOW | 없음 | - |
| ENV-001 | Dockerfile | 전용 사용자로 실행, 이미지 다이제스트 고정, 기본 webapps 제거 확인. | LOW | 없음 | - |
| ENV-002 | backend/varsql-web/src/main/resources/logback.xml | `totalSizeCap` 추가, 운영 기본 수준 info. | LOW | 없음 | - |
| ARCH-001 | backend/varsql-web/src/main/webapp/** | 전환 검증이 끝난 뒤 별도 승인으로 정리. 그 전에는 war 에서 제외하는 방법 검토. | MEDIUM | 없음 | /webstatic/** (인증 없이 제공) |
