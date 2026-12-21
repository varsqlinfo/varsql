# 07. 마이그레이션 매트릭스

> 기능 ID 는 02 문서 기준. 상태: 분석 / 개발 / 완료. 현재 전 항목 `분석`.
> 변경 방식 기호 — **재사용**: 기존 Service/Core 로직 유지, Controller 를 REST 로 정리 / **신규**: React 화면 신규 구현 / **교체**: 기존 구현을 신규 모듈로 대체

| ID | 기능명 | 기존 위치 | 기존 구현 방식 | 변경 대상 | 변경 방식 | 테스트 방법 | 상태 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A01 | 로그인/로그아웃/Remember-Me | `LoginController`, `SecurityConfigurer` | Spring Security 5 Form + JSP | Security 6 SecurityFilterChain + React 로그인 | 재사용(인증 서비스) + 신규(화면, JSON 인증 응답) | Security 통합테스트, E2E 로그인 | 개발 (SecurityFilterChain 전환·기존 규칙 유지, React 로그인 미착수) |
| A02 | 비밀번호 재설정 | `LoginController`, `VTEMAIL_TOKEN` | JSP + Mail | REST + React | 재사용 + 신규 | API Test, 메일 Mock | 분석 |
| A03 | 회원가입 | `JoinController` | JSP + Ajax | REST + React | 재사용 + 신규 | API Test, E2E | 분석 |
| A04 | SSO | `SsoController` | Redirect | 유지 + React 진입 연동 | 재사용 | 통합테스트 | 분석 |
| A05 | 초기 설치 | `AppSetupController` | JSP | REST + React | 재사용 + 신규 | 기존 `AppSetupControllerTest` 이전 | 분석 |
| A06 | 권한 분기 | `AuthorityTypeImpl` | 서버 Redirect | React Router Guard + 서버 권한 검사 | 재사용 + 신규 | 권한별 API 403 테스트 | 분석 |
| A07~A12 | 게스트/사용자 설정/쪽지/Q&A/파일 | `GuestController`, `User*Controller` | JSP + Ajax | REST + React | 재사용 + 신규 | API Test, Component Test | 분석 |
| A13 | i18n | `MessageController` | JS 리소스 | React i18n (서버 메시지 로드) | 재사용 | 단위테스트 | 분석 |
| B01~B07 | 관리자 기능 | `Admin*Controller`, `DriverProvierMgmtController` | JSP + pub.grid | REST + React(@daracl/grid, @daracl/form) | 재사용 + 신규 | API Test, E2E | 분석 |
| C01~C15 | 매니저 기능 | `manager/*Controller` | JSP + pub.grid | REST + React | 재사용 + 신규 | API Test, E2E | 분석 |
| D01~D05 | DB 정보/객체 트리/메타/DDL | `DatabaseController`, `_ui.dbSchemaObject`, `_ui.dbObjectMetadata` | JSP + jQuery | REST + React 패널(DB Explorer, Metadata) | 재사용(core 메타) + 신규 | H2 대상 통합테스트, Component Test | 분석 |
| D06 | SQL 실행 | `SQLServiceImpl.sqlExecute`, `SQLUtils`, core executor | Ajax JSON | 동일 API(REST 정리) + React SQL Editor/Result | **재사용(로직 변경 금지)** | H2 통합테스트(다중 SQL, limit, 오류 rollback), Regression | 분석 |
| D07 | SQL 실행 취소 | `SqlExecuteManager` | Ajax | 동일 + AbortController 연동 | 재사용 | 장시간 쿼리 취소 통합테스트 | 분석 |
| D08 | SQL 포맷 | `/sql/base/format` | Ajax | 동일 | 재사용 | 기존 `VarsqlFormatter*Test` + API Test | 분석 |
| D09 | 결과 Export/다운로드 | `SQLServiceImpl.dataExport`, `gridDownload` | 스트리밍 다운로드 | 동일(Blob 다운로드) | 재사용 | 대용량 Export 테스트 | 분석 |
| D10~D11 | SQL 파일 / 다중 Editor 탭 상태 | `SQLFileController`, `$.pubTab` | Ajax + pub.tab | REST + React Editor 탭(애플리케이션 상태) | 재사용 + 신규 | Component Test, E2E 다중 Editor | 분석 |
| D12 | DB 환경설정 | `DatabasePreferencesController` | JSP 팝업 | React Dialog + @daracl/form | 재사용 + 신규 | API Test | 분석 |
| D13 | 레이아웃 저장/복원/초기화 | `_ui.layout`, `_ui.preferences`, `VTPREFERENCES` | Golden Layout `toConfig()` | **varsql-layout** + 동일 저장 API | **교체** + 기존 JSON 변환기 | Layout Unit/Integration, 기존 저장값 변환 테스트 | 개발 (varsql-layout 완료, React 화면 연동 전) |
| D14~D17 | 명세서/DDL/데이터 Export, Import | `ExportController`, `FileImportExportController` | JSP 팝업 | React 화면 | 재사용 + 신규 | API Test, 파일 비교 | 분석 |
| D18~D22 | 유틸(테이블생성, DDL변환, 컬럼검색, 비교, 다중DB실행) | `DatabaseUtilsController`, `DatabaseSourceGenerateController` | JSP 팝업 (+multiDbSqlExecute 는 Golden Layout) | React 화면 (+varsql-layout) | 재사용 + 신규/교체 | API Test, E2E | 분석 |
| D23 | 확장 상세보기 | `detailView.jsp` | Golden Layout + localStorage | React + varsql-layout | 교체 | Component Test | 분석 |
| D24 | 용어집/이력 패널 | `PluginController`, plugin 컴포넌트 | 동적 GL 패널 | varsql-layout 동적 패널 | 교체 | E2E 패널 추가/닫기 | 분석 |
| D25 | 테마/찾기/undo·redo/비교/새 창 | `_ui.headerMenu` | jQuery | React 메뉴 + Editor 기능 | 신규 | Component Test | 분석 |
| D26~D28 | 게시판/진행정보/WebSocket | `BoardController`, `ProgressInfoController`, STOMP | JSP + STOMP | React + @stomp/stompjs | 재사용 + 신규 | 통합테스트 | 분석 |
| E01~E04 | 파일/에러/배치이력/도움말 | 공통 Controller | JSP | REST + React | 재사용 + 신규 | API Test | 분석 |
| X01 | Java 21 / Boot 3.5 / Jakarta | 전체 | Boot 2.6.6, Java 17 | Boot 3.5.x, Java 21, Gradle 8 | 전환 | 전체 빌드 + 기존 테스트 46개 | 개발 (빌드·기존 테스트 46/46 통과·war 기동 확인, 상세: 08 문서) |
| X02 | Golden Layout 제거 | `goldenlayout*.js/css`, include JSP | 라이브러리 | varsql-layout | 교체(동등성 검증 후 삭제) | 05 문서 기능표 전 항목 테스트 | 개발 (라이브러리 완료, 기존 코드 제거는 동등성 검증 후) |
| X03 | 배포 | `Dockerfile`(Tomcat 9 WAR) | WAR | Boot 3 (WAR 또는 실행 jar) + React 정적 리소스, `/varsql` 유지 | 전환 | Docker 기동 테스트 | 분석 |
