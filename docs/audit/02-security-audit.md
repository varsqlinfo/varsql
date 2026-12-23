# 보안 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

인증, 인가, 입력 처리, 파일, 비밀 정보, API, AI 를 OWASP Top 10 / API Top 10 항목에 따라 봤다. 아래 "확인한 영역" 밖은 미검증이다.

## 확인한 영역과 결과

| 영역 | 결과 |
|---|---|
| URL 인가 규칙, 설치 전 필터 | 규칙 확인. 문제: SEC-001(업로드), SEC-013 |
| 로그인 / 비밀번호 재설정 | SEC-003, SEC-004 |
| DB 접근(conuid) · 매니저 담당 DB | 인터셉터 확인. 빠진 경로: SEC-005 |
| 사용자 관리(차단, 승인, 비밀번호 초기화) | 역할 우선순위 검사 있음. BUG-002 |
| 파일 업로드 / 다운로드 / 이미지 | SEC-001, SEC-002, SEC-014. 경로 탈출은 오탐(SEC-017) |
| SQL 실행 | SEC-009, SEC-016 |
| AI | SEC-010 |
| CSRF, 헤더, 쿠키, WebSocket | SEC-006, SEC-011, SEC-012. 기존 경로는 오탐(SEC-018) |
| 비밀 정보(소스 · 설정 · 로그) | SEC-007, SEC-008, SEC-015 |
| 명령 실행, 역직렬화, XXE, 템플릿 주입 | 검색 결과 해당 코드 없음 / 방어 확인 |

## 확인하지 못한 영역

SSO 처리기 구현, 게시판 / 쪽지 / Q&A 의 글 단위 소유권 전수, 관리자 · 매니저 API 각 메서드의 입력 검증 전수, 가져오기(압축 해제 포함), 내보내기, 드라이버 로딩, 외부 jar 내부.

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| SEC-001 | HIGH | CONFIRMED | P1 | 공용 파일 업로드 API 에 권한 구분 · 파일 검증이 없다 |
| SEC-002 | MEDIUM | CONFIRMED | P1 | 업로드 / 요청 크기 제한이 모두 꺼져 있다 |
| SEC-003 | MEDIUM | CONFIRMED | P1 | 로그인 실패 횟수 제한 / 잠금이 없다 |
| SEC-004 | MEDIUM | CONFIRMED | P1 | 비밀번호 재설정 흐름의 여러 약점 |
| SEC-005 | MEDIUM | CONFIRMED | P1 | 매니저 백업 파일 다운로드가 담당 DB 를 확인하지 않는다(IDOR) |
| SEC-006 | MEDIUM | CONFIRMED | P2 | WebSocket 이 모든 출처를 허용하고 CSRF 채널 검사를 꺼 두었다 |
| SEC-007 | MEDIUM | CONFIRMED | P1 | 예외 발생 시 요청 파라미터 전체를 로그에 남기고, 기본 로그 수준이 debug 다 |
| SEC-008 | MEDIUM | CONFIRMED | P2 | DB 비밀번호 / AI 키 암호화 키의 기본값이 소스와 기본 설정에 들어 있다 |
| SEC-009 | MEDIUM | CONFIRMED | P2 | 사용자별 SQL 명령 통제가 없다(조회 건수만 제한) |
| SEC-010 | MEDIUM | CONFIRMED | P2 | AI SQL 도우미에 사용자별 사용량 / 비용 한도가 없고 스키마 정보가 외부로 나간다 |
| SEC-011 | LOW | CONFIRMED | P3 | 로그아웃이 GET 이고 CSRF 검사에서 빠져 있다 |
| SEC-012 | LOW | CONFIRMED | P3 | HSTS 를 끄고 세션 쿠키 Secure / SameSite 를 정하지 않았다 |
| SEC-013 | LOW | CONFIRMED | P3 | 설치 전에는 누구나 설치(관리자 계정 생성)를 실행할 수 있다 |
| SEC-014 | LOW | CONFIRMED | P3 | 게시판 이미지 업로드가 이미지 형식을 확인하지 않는다 |
| SEC-015 | INFO | SUSPECTED | P3 | data.sql 에 기본 계정(관리자 / 사용자)이 들어 있다 |
| SEC-016 | INFO | CONFIRMED | P3 | 메타 정보 / DDL 템플릿의 `${}` 치환 |
| SEC-017 | INFO | FALSE_POSITIVE | P3 | 업로드 경로 탈출(`..`) |
| SEC-018 | INFO | FALSE_POSITIVE | P3 | 기존 화면 경로의 CSRF 검사 제외 |

## 상세

### SEC-001 공용 파일 업로드 API 에 권한 구분 · 파일 검증이 없다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | HIGH |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/fileupload/FileUploadController.java, backend/varsql-web/src/main/java/com/varsql/web/common/service/FileUploadService.java, backend/varsql-web/src/main/java/com/varsql/web/common/constants/UploadFileType.java |
| 클래스 / 메서드 | FileUploadController.fileUploads / FileUploadService.saveFile |
| 관련 API | POST /api/files?div=&fileContId= |
| 관련 테이블 | VTFILE(파일 정보) |
| 문제 내용 | `/api/files` 는 Security 규칙상 `anyRequest().authenticated()` 에만 걸려 GUEST 를 포함한 모든 로그인 사용자가 호출할 수 있다. 요청의 `div` 로 저장 구분을 고르고 `fileContId` 로 하위 폴더를 정하는데, `div=jdbcDriver` 는 원본 파일명 그대로(`orginFileName=true`) `jdbcDriver/{fileContId}/{파일명}` 에 저장한다. 확장자 · 형식 · 크기 검증이 없다. |
| 발생 원인 | 업로드 구분(div)별 허용 역할과 허용 확장자를 서버에서 정하지 않고 요청 값을 그대로 쓴다. |
| 발생 조건 | 로그인한 사용자. 기존 드라이버 jar 를 덮어쓰려면 드라이버 제공자 id(폴더명)와 파일명을 알아야 한다(관리자 API 로만 조회되므로 일반 사용자는 추측이 필요). |
| 영향 범위 | 임의 형식 파일을 서버에 저장(디스크 사용), 조건이 맞으면 관리자가 올린 JDBC 드라이버 jar 교체 → 드라이버 로딩 시 서버에서 임의 코드 실행으로 이어질 수 있다. 드라이버 교체 → 실행까지의 연결은 동적으로 재현하지 않았다. |
| 검증 방법 / 결과 | 코드 추적: SecurityConfigurer 인가 규칙, FileUploadService.saveFile, UploadFileType. 경로 탈출(`..`)은 FileUtils.normalize / pathConcat 실행으로 차단됨을 확인(SEC-017). |
| 개선 방안 | ① `div` 별 허용 역할 표를 서버에 둔다(jdbcDriver 는 ADMIN, board 는 해당 게시판 권한자 등). ② 구분별 허용 확장자 화이트리스트와 최대 크기. ③ 이미 있는 파일은 덮어쓰지 않거나 새 이름으로 저장. ④ `fileContId` 는 서버가 만든 값만 허용(형식 검사). |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P1 |
| 관련 문제 | SEC-002, SEC-014, SEC-017 |

### SEC-002 업로드 / 요청 크기 제한이 모두 꺼져 있다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/resources/application.properties |
| 클래스 / 메서드 | spring.servlet.multipart.max-file-size / max-request-size / server.tomcat.max-http-form-post-size / max-swallow-size = -1 |
| 관련 API | 모든 multipart / form POST |
| 관련 테이블 | - |
| 문제 내용 | 네 설정이 모두 `-1`(무제한)이다. 로그인한 사용자 누구나 매우 큰 파일 / 본문을 보낼 수 있다. |
| 발생 원인 | 대용량 가져오기(import)를 위해 전역으로 제한을 풀었다. |
| 발생 조건 | 로그인 사용자(파일 업로드), 또는 form POST 를 받는 모든 경로. |
| 영향 범위 | 디스크 · 메모리 고갈로 서비스 중단. |
| 검증 방법 / 결과 | 설정 파일 확인. 실제 대용량 전송 시험은 하지 않았다. |
| 개선 방안 | 전역 기본 상한(예: 100MB)을 두고, 가져오기처럼 큰 파일이 필요한 경로만 별도 상한을 둔다. 사용자 / DB 별 저장 용량 한도도 검토. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P1 |
| 관련 문제 | SEC-001 |

### SEC-003 로그인 실패 횟수 제한 / 잠금이 없다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/security/VarsqlAuthenticationProvider.java, backend/varsql-web/src/main/java/com/varsql/web/security/VarsqlAuthenticationFailHandler.java |
| 클래스 / 메서드 | VarsqlAuthenticationProvider.authenticate |
| 관련 API | POST /login_check |
| 관련 테이블 | VTUSER |
| 문제 내용 | 인증 실패를 세거나 지연 / 잠금하는 코드가 없다(security 패키지와 사용자 엔티티에서 실패 횟수 관련 필드 · 로직 없음). |
| 발생 원인 | 기능 미구현. |
| 발생 조건 | 로그인 화면에 접근 가능한 누구나. |
| 영향 범위 | 비밀번호 무차별 대입 / 사전 공격. |
| 검증 방법 / 결과 | 코드 검색(failCount, lock 등)과 인증 흐름 읽기. |
| 개선 방안 | 계정별 · IP 별 실패 횟수 기록 후 일정 횟수 초과 시 지연 또는 일시 잠금, 잠금 해제 절차(관리자 / 시간 경과), 실패 로그. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P1 |
| 관련 문제 | SEC-004 |

### SEC-004 비밀번호 재설정 흐름의 여러 약점

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/common/service/UserCommonService.java (64-148), backend/varsql-web/src/main/java/com/varsql/web/common/controller/AuthApiController.java |
| 클래스 / 메서드 | UserCommonService.sendPasswordMail / isValidToken / resetPassword |
| 관련 API | POST /api/auth/password/reset-mail, GET /api/auth/password/token-check, POST /api/auth/password/reset |
| 관련 테이블 | VTUSER, 메일 토큰 테이블 |
| 문제 내용 | ① 아이디 · 메일이 맞지 않으면 404, 맞으면 성공을 돌려줘 계정 존재 여부를 알 수 있다. ② 요청 횟수 제한이 없어 메일 폭탄 / 열거에 쓸 수 있다. ③ 재설정 주소(토큰 포함)를 debug 로그에 남긴다(기본 로그 수준이 debug — SEC-007). ④ `resetPassword` 가 토큰 종류(tokenType)를 확인하지 않는다. ⑤ 새 비밀번호에 길이 · 복잡도 검사가 없다. ⑥ 재설정 후 기존 세션 / 자동 로그인 토큰을 끊지 않는다. |
| 발생 원인 | 검증 · 제한 로직 누락. |
| 발생 조건 | 익명 사용자(재설정 방식이 EMAIL 일 때 메일 발송). |
| 영향 범위 | 계정 열거, 메일 남용, 로그를 볼 수 있는 사람의 계정 탈취, 약한 비밀번호 설정. |
| 검증 방법 / 결과 | 코드 읽기. 메일 서버가 필요해 실제 발송은 시험하지 않았다. |
| 개선 방안 | ① 결과와 무관하게 같은 응답. ② 계정 / IP 별 요청 제한. ③ 토큰을 로그에 남기지 않음. ④ tokenType = RESET_PASSWORD 확인. ⑤ 가입과 같은 비밀번호 정책 적용. ⑥ 재설정 시 remember-me 토큰 삭제. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P1 |
| 관련 문제 | SEC-003, SEC-007 |

### SEC-005 매니저 백업 파일 다운로드가 담당 DB 를 확인하지 않는다(IDOR)

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/FileDownloadController.java, backend/varsql-web/src/main/java/com/varsql/web/common/interceptor/ManagerDbAuthInterceptor.java |
| 클래스 / 메서드 | FileDownloadController.backupFileDownload |
| 관련 API | GET /api/manager/backup-files/{histSeq}/download |
| 관련 테이블 | 실행 이력(ExecutionHistoryEntity) |
| 문제 내용 | 역할(MANAGER / ADMIN)만 확인하고, `histSeq` 의 이력이 요청한 매니저가 담당하는 DB 의 것인지 확인하지 않는다. ManagerDbAuthInterceptor 는 vconnid 파라미터 / taskId / jobUid 만 검사해 이 경로는 통과한다. 내려줄 파일 경로는 이력의 `customInfo.filePath` 값을 그대로 쓴다. |
| 발생 원인 | 인터셉터의 검사 대상에 histSeq 가 없다. |
| 발생 조건 | MANAGER 역할. histSeq 는 순번이라 추측이 쉽다. |
| 영향 범위 | 담당하지 않는 DB 의 데이터 / DDL 백업 파일(실데이터 포함) 유출. |
| 검증 방법 / 결과 | 코드 추적(인터셉터 조건 → 컨트롤러). 동적 재현은 하지 않았다. |
| 개선 방안 | 이력 → Job → vconnid 를 구해 `ManagerDbAccessService.checkVconnids` 로 확인. 파일 경로가 백업 루트 아래인지도 검사. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P1 |
| 관련 문제 | - |

### SEC-006 WebSocket 이 모든 출처를 허용하고 CSRF 채널 검사를 꺼 두었다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/configuration/websocket/WebSocketBrokerConfig.java (84-86), backend/varsql-web/src/main/java/com/varsql/web/configuration/websocket/WebSocketSecurityConfig.java |
| 클래스 / 메서드 | registerStompEndpoints / csrfChannelInterceptor |
| 관련 API | /ws/** (SockJS / STOMP) |
| 관련 테이블 | - |
| 문제 내용 | `setAllowedOriginPatterns("*")` 이고, `csrfChannelInterceptor` 빈을 빈 구현으로 바꿔 STOMP CONNECT 의 CSRF 토큰 검사를 없앴다. `/ws/**` 는 HTTP CSRF 검사에서도 제외된다. |
| 발생 원인 | 연결 편의를 위한 설정. |
| 발생 조건 | 로그인한 사용자가 공격자 페이지를 연다. 세션 쿠키의 SameSite 처리(브라우저 기본값)에 따라 실제 성립 여부가 달라진다. |
| 영향 범위 | 교차 사이트 WebSocket 탈취: 사용자 앞으로 오는 알림 / 메시지 수신. |
| 검증 방법 / 결과 | 설정 코드 확인. 브라우저 재현은 하지 않았다. |
| 개선 방안 | 허용 출처를 서비스 주소로 제한하고, CSRF 채널 인터셉터를 기본 구현으로 되돌린 뒤 화면이 CONNECT 헤더에 토큰을 싣게 한다. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P2 |
| 관련 문제 | SEC-012 |

### SEC-007 예외 발생 시 요청 파라미터 전체를 로그에 남기고, 기본 로그 수준이 debug 다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/exception/handler/GlobalExceptionHandler.java (367 부근), backend/varsql-web/src/main/resources/logback.xml (116, 125), backend/varsql-web/src/main/java/com/varsql/web/app/database/controller/SQLController.java (50) |
| 클래스 / 메서드 | GlobalExceptionHandler.exceptionRequestHandle |
| 관련 API | 예외가 나는 모든 요청 |
| 관련 테이블 | - |
| 문제 내용 | `logger.error(..., HttpUtils.getServletRequestParam(request))` 로 파라미터 전체를 남긴다. 가입 / 비밀번호 변경(upw), DB 등록(vpw), AI 제공자(apiKey) 요청에서 예외가 나면 그 값이 로그에 들어갈 수 있다. `com.varsql` 로거 기본 수준이 debug 라 실행 SQL, 비밀번호 재설정 주소도 남는다. 파라미터 마스킹 여부는 외부 jar(daracl-common)라 확인하지 못했다. |
| 발생 원인 | 진단 편의를 위한 전체 기록. |
| 발생 조건 | 해당 요청 처리 중 예외. |
| 영향 범위 | 로그 파일 / 오류 로그 화면을 볼 수 있는 사람에게 비밀 값 노출. |
| 검증 방법 / 결과 | 코드와 logback 설정 확인. |
| 개선 방안 | 비밀 필드 이름(upw, vpw, apiKey, password, token …)을 가리는 마스킹 함수를 거쳐 기록. 운영 기본 수준은 info, SQL 본문은 별도 감사 로그로. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P1 |
| 관련 문제 | SEC-004 |

### SEC-008 DB 비밀번호 / AI 키 암호화 키의 기본값이 소스와 기본 설정에 들어 있다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/src/main/java/com/varsql/core/configuration/Configuration.java (399-401), backend/varsql-core/src/main/resources/config/varsql.properties |
| 클래스 / 메서드 | Configuration.getDbPwSecurityKey |
| 관련 API | - |
| 관련 테이블 | DB 접속 정보(VPW), AI 제공자(API_KEY) |
| 문제 내용 | `varsql.db.pw.secret.key` 가 없으면 소스에 적힌 고정 키를 쓴다. 기본 properties 에도 같은 항목이 있다. 설치 과정(AppSetupService 304)은 무작위 값으로 바꿔 쓰지만, 설치 없이 설정 파일을 직접 두거나 항목이 빠지면 공개된 키로 암호화된다. |
| 발생 원인 | 기본값 편의. |
| 발생 조건 | 설치 절차를 거치지 않은 배포, 또는 설정 항목 누락. |
| 영향 범위 | DB 파일을 얻은 사람이 접속 DB 비밀번호와 AI API 키를 복호화. |
| 검증 방법 / 결과 | 코드 확인. 설치 시 키 교체 코드도 확인. 키 생성 난수의 품질(PasswordUtil, 외부 jar)은 확인하지 못했다. |
| 개선 방안 | 기본값을 없애고 키가 없으면 기동을 막는다. 키는 환경 변수 / 별도 파일로 분리하고 교체 절차(재암호화)를 둔다. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P2 |
| 관련 문제 | - |

### SEC-009 사용자별 SQL 명령 통제가 없다(조회 건수만 제한)

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web / varsql-core |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/database/service/SQLServiceImpl.java (150-260), backend/varsql-core/src/main/java/com/varsql/core/sql/util/SQLUtils.java |
| 클래스 / 메서드 | SQLServiceImpl.sqlExecute |
| 관련 API | POST /api/databases/{conuid}/sql/execute 외 |
| 관련 테이블 | 대상 DB |
| 문제 내용 | DB 에 배정된 사용자는 접속 계정 권한 안에서 DDL / DML / DCL 을 모두 실행할 수 있다. 서버가 거는 통제는 조회 건수 상한(`maxSelectCount`, 관리자는 제외)뿐이고, 명령 종류 제한 · 읽기 전용 모드가 없다. "스키마 보기" 설정은 화면 표시 옵션이며 접근 통제가 아니다. |
| 발생 원인 | SQL 도구라는 제품 성격. 통제를 DB 계정 권한에 맡긴다. |
| 발생 조건 | DB 에 배정된 USER 이상. |
| 영향 범위 | 접속 계정 권한이 크면 데이터 변경 / 삭제 / 권한 변경까지 가능. |
| 검증 방법 / 결과 | 코드 검색(명령 제한 로직 없음)과 실행 경로 읽기. |
| 개선 방안 | ① 접속 계정은 최소 권한으로(운영 지침). ② 접속 정보에 "읽기 전용" / 허용 명령 종류 설정을 두고 파싱 결과로 차단(보조 통제). ③ 실행 시간 제한과 감사 로그. |
| 수정 난이도 | HIGH |
| 수정 우선순위 | P2 |
| 관련 문제 | SEC-010, SEC-016 |

### SEC-010 AI SQL 도우미에 사용자별 사용량 / 비용 한도가 없고 스키마 정보가 외부로 나간다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | MEDIUM |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/ai/sql/AiSqlService.java, backend/varsql-web/src/main/java/com/varsql/web/app/ai/provider/AiChatClients.java, backend/varsql-web/src/main/java/com/varsql/web/app/ai/sql/AiSchemaReader.java |
| 클래스 / 메서드 | AiSqlService.process |
| 관련 API | POST /api/databases/{conuid}/ai/sql/{generate,refine,fix} |
| 관련 테이블 | AI 대화 메시지 |
| 문제 내용 | 요청당 max tokens 와 시간 제한은 있으나 사용자 / 기간별 호출 횟수 · 토큰 한도가 없다. 테이블 / 컬럼 이름 등 스키마 정보와 사용자가 쓴 SQL 이 외부 AI 제공자로 전송된다. 대화 이력은 사용자 + DB 단위로 분리되어 있고(확인), 생성된 SQL 은 자동 실행하지 않는다. |
| 발생 원인 | 한도 기능 미구현. |
| 발생 조건 | DB 에 배정된 사용자. |
| 영향 범위 | 과금 폭증, 내부 스키마 정보의 외부 반출. |
| 검증 방법 / 결과 | 코드 읽기(한도 관련 코드 없음, 소유권 검사 있음). |
| 개선 방안 | 사용자 / 일 단위 호출 · 토큰 한도, 관리자용 사용량 화면, DB 별 "AI 전송 허용" 설정과 고지 문구. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P2 |
| 관련 문제 | SEC-009 |

### SEC-011 로그아웃이 GET 이고 CSRF 검사에서 빠져 있다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/configuration/SecurityConfigurer.java (109-111, 203-210) |
| 클래스 / 메서드 | logoutRequestMatcher |
| 관련 API | GET /logout |
| 관련 테이블 | - |
| 문제 내용 | 다른 사이트의 이미지 태그 등으로 사용자를 강제로 로그아웃시킬 수 있다. |
| 발생 원인 | 기존 동작 유지. |
| 발생 조건 | 로그인 사용자가 공격자 페이지 방문. |
| 영향 범위 | 불편(작업 중단) 수준. |
| 검증 방법 / 결과 | 설정 확인. |
| 개선 방안 | POST + CSRF 토큰으로 변경(화면은 이미 API 호출 방식). |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### SEC-012 HSTS 를 끄고 세션 쿠키 Secure / SameSite 를 정하지 않았다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/configuration/SecurityConfigurer.java (161-163), backend/varsql-web/src/main/resources/application.properties |
| 클래스 / 메서드 | headers.httpStrictTransportSecurity(disable) |
| 관련 API | 전체 |
| 관련 테이블 | - |
| 문제 내용 | HSTS 비활성, `server.servlet.session.cookie.secure / same-site` 미설정. CSRF 쿠키는 화면이 읽어야 해서 httpOnly 가 꺼져 있다(double submit 방식, 의도된 설정). |
| 발생 원인 | HTTP 로도 쓰는 설치형 제품. |
| 발생 조건 | HTTPS 로 운영하는 경우. |
| 영향 범위 | 다운그레이드 / 쿠키 노출 여지. |
| 검증 방법 / 결과 | 설정 확인. |
| 개선 방안 | HTTPS 운영용 프로필에서 HSTS, cookie.secure=true, same-site=lax 를 켠다. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-006 |

### SEC-013 설치 전에는 누구나 설치(관리자 계정 생성)를 실행할 수 있다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/app/setup/controller/AppSetupController.java, backend/varsql-web/src/main/java/com/varsql/web/common/filter/AppInitFilter.java |
| 클래스 / 메서드 | AppSetupController.install |
| 관련 API | POST /api/setup/install |
| 관련 테이블 | 전체(초기 생성) |
| 문제 내용 | 설정 파일이 없는 동안 설치 API 가 인증 없이 열려 있다. 설치 후에는 컨트롤러 자체가 등록되지 않는다(조건부 빈, 확인). |
| 발생 원인 | 첫 실행 설치 방식. |
| 발생 조건 | 설치 전 서버가 네트워크에 노출. |
| 영향 범위 | 제3자가 먼저 설치해 관리자 계정을 차지. |
| 검증 방법 / 결과 | 코드 확인. |
| 개선 방안 | 설치 전에는 로컬 접속만 허용하거나, 기동 로그에 찍은 1회용 설치 토큰을 요구. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### SEC-014 게시판 이미지 업로드가 이미지 형식을 확인하지 않는다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/common/controller/fileupload/FileUploadController.java, backend/varsql-web/src/main/java/com/varsql/web/common/controller/DownloadController.java |
| 클래스 / 메서드 | imgFileUpload / imgView |
| 관련 API | POST /api/files/images, GET /api/files/images/{fileId} |
| 관련 테이블 | - |
| 문제 내용 | 아무 파일이나 이미지로 저장하고 `inline` 으로 돌려준다. 저장 이름에 확장자가 없어 콘텐츠 형식이 정해지지 않으므로(브라우저가 실행하지 않음) 실제 위험은 낮다. 조회 id 형식은 정규식으로 제한된다(확인). |
| 발생 원인 | 형식 검사 누락. |
| 발생 조건 | 로그인 사용자. |
| 영향 범위 | 이미지가 아닌 파일의 저장소로 악용. |
| 검증 방법 / 결과 | 코드 확인. |
| 개선 방안 | 확장자 + 매직 넘버로 이미지 여부 확인, 크기 상한. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-001 |

### SEC-015 data.sql 에 기본 계정(관리자 / 사용자)이 들어 있다

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | INFO |
| 검증 상태 | SUSPECTED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/resources/data.sql |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | VTUSER |
| 문제 내용 | `varsqladmin`, `user` 계정을 넣는 구문이 있다. `spring.sql.init.mode=never` 이고 코드에서 참조를 찾지 못해 쓰이지 않는 것으로 보이나, 배포물에는 포함된다. |
| 발생 원인 | 과거 초기 데이터. |
| 발생 조건 | 누군가 수동으로 실행하는 경우. |
| 영향 범위 | 알려진 비밀번호의 관리자 계정 생성. |
| 검증 방법 / 결과 | 참조 검색(없음). |
| 개선 방안 | 쓰지 않으면 삭제. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### SEC-016 메타 정보 / DDL 템플릿의 `${}` 치환

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | INFO |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/src/main/resources/db/**/*.xml |
| 클래스 / 메서드 | - |
| 관련 API | /api/databases/{conuid}/objects, DDL 생성 등 |
| 관련 테이블 | 대상 DB |
| 문제 내용 | xml 템플릿에 `${}` 가 664 곳 있다(스키마 / 객체 이름 치환). 사용자는 같은 접속 계정으로 임의 SQL 을 실행할 수 있으므로 권한 상승은 아니다. SEC-009 에서 명령 통제를 넣는다면 이 경로가 우회 수단이 되므로 함께 봐야 한다. |
| 발생 원인 | 객체 이름은 바인딩할 수 없다. |
| 발생 조건 | DB 배정 사용자. |
| 영향 범위 | 현재 구조에서는 추가 위험 없음. |
| 검증 방법 / 결과 | 검색 수치와 대표 파일 확인. 664 곳 전수 검토는 하지 않았다. |
| 개선 방안 | 객체 이름은 식별자 검증(허용 문자) 후 인용. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-009 |

### SEC-017 업로드 경로 탈출(`..`)

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | INFO |
| 검증 상태 | FALSE_POSITIVE |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/common/service/FileUploadService.java |
| 클래스 / 메서드 | saveFile |
| 관련 API | POST /api/files |
| 관련 테이블 | - |
| 문제 내용 | `fileContId` / 파일명에 `../` 를 넣어 업로드 루트 밖에 쓰는 경로를 의심했으나, `FileUtils.normalize` / `pathConcat` 이 `..` 를 지운다. 실제 실행 결과: `../../x/evil.jar` → `/x/evil.jar`, `pathConcat("jdbcDriver", "../../outside")` → `jdbcDriver/outside`. |
| 발생 원인 | - |
| 발생 조건 | - |
| 영향 범위 | 없음. |
| 검증 방법 / 결과 | 라이브러리 함수를 직접 실행해 확인. |
| 개선 방안 | 방어를 라이브러리 동작에만 기대지 말고, 최종 경로가 루트 아래인지 검사하는 코드를 한 줄 더하면 좋다. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-001 |

### SEC-018 기존 화면 경로의 CSRF 검사 제외

| 항목 | 내용 |
|---|---|
| 분류 | SECURITY |
| 위험도 | INFO |
| 검증 상태 | FALSE_POSITIVE |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/configuration/SecurityConfigurer.java (124-126) |
| 클래스 / 메서드 | csrfRequireRequestMatcher |
| 관련 API | /api 밖 경로 |
| 관련 테이블 | - |
| 문제 내용 | CSRF 검사가 "ajax 헤더가 있는 요청"과 "/api 의 상태 변경 요청"에만 걸려, 헤더 없는 기존 경로 POST 는 검사하지 않는다. 다만 /api 밖에 남은 컨트롤러는 화면 열기 / 조회뿐이고 상태를 바꾸는 엔드포인트가 없다. |
| 발생 원인 | - |
| 발생 조건 | - |
| 영향 범위 | 현재 없음. /api 밖에 상태 변경 엔드포인트를 추가하면 문제가 된다. |
| 검증 방법 / 결과 | /api 밖 매핑 전수 확인. |
| 개선 방안 | 규칙을 "GET 류를 뺀 모든 요청"으로 단순화. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |
