# 프로그램 오류 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

예외 처리와 자원 사용 패턴을 전체 검색으로 보고, 읽은 파일에서 논리 오류를 찾았다. 비즈니스 로직 전수 검토는 하지 않았다(이전 작업의 API 연동 테스트 결과는 docs/11-API-INTEGRATION-TEST.md).

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| BUG-001 | MEDIUM | CONFIRMED | P2 | SQL 실행 취소 때마다 스레드 풀을 만들고 닫지 않는다 |
| BUG-002 | LOW | CONFIRMED | P3 | 사용자 차단: 대상 권한이 더 높아 아무것도 바꾸지 않아도 성공으로 응답한다 |
| BUG-003 | LOW | CONFIRMED | P3 | 예외 무시 · 콘솔 출력이 남아 있다 |
| BUG-004 | LOW | SUSPECTED | P3 | 사용자 파일 상세의 한 분기만 업로드 루트를 붙이지 않고 파일을 연다 |
| BUG-005 | LOW | CONFIRMED | P3 | 화면 테스트 일부가 부하 상황에서 흔들린다 |
| BUG-006 | INFO | CONFIRMED | P2 | 스케줄 cron 의 `99` 가 유효한 값으로 통과한다 |

## 상세

### BUG-001 SQL 실행 취소 때마다 스레드 풀을 만들고 닫지 않는다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/src/main/java/com/varsql/core/sql/beans/ExecuteStatementInfo.java (48-52) |
| 클래스 / 메서드 | ExecuteStatementInfo.abortConnection |
| 관련 API | POST /api/databases/{conuid}/sql/cancel 등 |
| 관련 테이블 | - |
| 문제 내용 | `conn.abort(Executors.newSingleThreadExecutor())` — 호출마다 새 실행기를 만들고 shutdown 하지 않는다. 한 번 쓰인 스레드는 종료되지 않고 남는다. |
| 발생 원인 | 실행기 재사용 / 종료 누락. |
| 발생 조건 | 실행 취소를 반복. |
| 영향 범위 | 스레드 누수 → 장시간 운영 시 자원 고갈. |
| 검증 방법 / 결과 | 코드 확인. |
| 개선 방안 | `JdbcUtils.NETWORK_TIMEOUT_EXECUTOR` 처럼 데몬 스레드 공용 실행기를 쓰거나 `Runnable::run` 으로 바로 실행. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P2 |
| 관련 문제 | - |

### BUG-002 사용자 차단: 대상 권한이 더 높아 아무것도 바꾸지 않아도 성공으로 응답한다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/manager/service/UserMgmtServiceImpl.java (updateBlockYn) |
| 클래스 / 메서드 | UserMgmtServiceImpl.updateBlockYn |
| 관련 API | PUT /api/manager/users/{viewid}/block |
| 관련 테이블 | VTUSER |
| 문제 내용 | 역할 우선순위 비교가 거짓이면 저장을 건너뛰지만 `ResponseResult.item(1)` 을 돌려준다. 같은 클래스의 다른 기능은 `checkModifiableTargets` 로 403 을 낸다. |
| 발생 원인 | 분기 누락. |
| 발생 조건 | 매니저가 관리자 / 다른 매니저를 차단 시도. |
| 영향 범위 | 화면에 성공으로 보임(권한 우회는 아님). |
| 검증 방법 / 결과 | 코드 확인. |
| 개선 방안 | `checkModifiableTargets` 를 써서 403. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### BUG-003 예외 무시 · 콘솔 출력이 남아 있다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core / varsql-web |
| 파일 경로 | backend/varsql-core/src/main/java/com/varsql/core/configuration/VarsqlPluginConfig.java, backend/varsql-core/src/main/java/com/varsql/core/data/importdata/ImportXmlData.java, backend/varsql-core/src/main/java/com/varsql/core/db/meta/AbstractDBMeta.java, backend/varsql-core/src/main/java/com/varsql/core/sql/util/JdbcUtils.java 외 |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 빈 catch 블록 7 곳(4 개 파일), `printStackTrace()` 9 곳, `System.out / err` 22 곳, `catch (Throwable)` 15 곳. |
| 발생 원인 | 과거 코드. |
| 발생 조건 | - |
| 영향 범위 | 장애 원인 추적이 어렵고 로그 정책을 벗어난 출력. |
| 검증 방법 / 결과 | 전체 검색 수치. 각 위치의 타당성은 개별 검토하지 않았다. |
| 개선 방안 | 최소한 debug 로그를 남기고, 콘솔 출력은 로거로. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### BUG-004 사용자 파일 상세의 한 분기만 업로드 루트를 붙이지 않고 파일을 연다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | LOW |
| 검증 상태 | SUSPECTED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/user/service/UserPreferencesServiceFileImpl.java (122, 149) |
| 클래스 / 메서드 | UserPreferencesServiceFileImpl.detail |
| 관련 API | GET /api/user/files/{fileId} |
| 관련 테이블 | 파일 정보 |
| 문제 내용 | 122 행은 `new File(entity.getFilePath())`(상대 경로 → 실행 위치 기준), 149 행은 `FileServiceUtils.getFileInfoToFile(entity)`(업로드 루트 기준)이다. 122 행 분기는 실행 위치가 업로드 루트의 상위가 아니면 파일을 찾지 못할 수 있다. |
| 발생 원인 | 경로 처리 불일치. |
| 발생 조건 | 해당 분기의 파일 형식. |
| 영향 범위 | 파일 내용 보기 실패. |
| 검증 방법 / 결과 | 코드 비교만 했고 어떤 형식이 122 행을 타는지 실행으로 확인하지 않았다. |
| 개선 방안 | 두 분기 모두 `getFileInfoToFile` 사용. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### BUG-005 화면 테스트 일부가 부하 상황에서 흔들린다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | frontend |
| 파일 경로 | frontend/tests/setup/setup-page.test.tsx, frontend/tests/workspace/db-preferences-dialog.test.tsx, frontend/tests/manager/boards-page.test.tsx |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 서버 두 개가 떠 있는 상태로 전체 테스트를 돌리면 매번 다른 테스트 1 건이 시간 초과 등으로 실패하고, 단독 실행 / 재실행에서는 통과한다(오늘 3 회 관찰). |
| 발생 원인 | 시간 의존 대기. |
| 발생 조건 | 장비 부하. |
| 영향 범위 | CI 신뢰도 저하. |
| 검증 방법 / 결과 | 실행 결과. |
| 개선 방안 | 고정 시간 대기 대신 조건 대기, 해당 테스트의 제한 시간 조정. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### BUG-006 스케줄 cron 의 `99` 가 유효한 값으로 통과한다

| 항목 | 내용 |
|---|---|
| 분류 | BUG |
| 위험도 | INFO |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/manager/service/SchedulerMgmtServiceImpl.java (validateSave) |
| 클래스 / 메서드 | validateSave |
| 관련 API | POST /api/manager/{data-backups,ddl-backups,task-jobs} |
| 관련 테이블 | Job |
| 문제 내용 | Quartz 가 필드 값 99 를 `*` 로 해석해 `99 99 99 * * ?` 가 "매초 실행"으로 등록된다(검수 이전 작업에서 테스트 서버에서 실제 발생). |
| 발생 원인 | Quartz 내부 상수와 겹침. |
| 발생 조건 | 매니저가 잘못된 식 입력. |
| 영향 범위 | 의도하지 않은 초 단위 반복 실행. |
| 검증 방법 / 결과 | 테스트 서버에서 재현된 적 있음. |
| 개선 방안 | 저장 전 각 필드의 숫자 범위를 직접 검사하고, 최소 실행 간격을 둔다. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P2 |
| 관련 문제 | - |
