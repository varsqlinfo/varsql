# 02. 기능 목록 (Feature Inventory)

> 소스에 실제로 존재하는 Controller 매핑과 화면(JSP/JS)을 기준으로 작성했다. ID 는 이후 마이그레이션 매트릭스(07)와 테스트 결과의 기준 키다.
> 진행 상태: 모든 항목 `분석`.

## A. 인증 / 사용자

| ID | 기능 | 기존 위치 |
| --- | --- | --- |
| A01 | 로그인 / 로그아웃 / Remember-Me | `LoginController` `/login`, `SecurityConfigurer` |
| A02 | 비밀번호 분실 / 재설정(이메일 토큰) | `LoginController`, `login/lostPassword.jsp`, `resetPassword.jsp`, `VTEMAIL_TOKEN` |
| A03 | 회원가입 (ID/이메일 중복확인) | `JoinController` `/join/save,/idCheck,/emailCheck` |
| A04 | SSO 로그인 | `SsoController` `/sso`, `common.sso` |
| A05 | 초기 설치(Setup) | `AppSetupController` `/setup,/install` |
| A06 | 권한 구분 GUEST/USER/MANAGER/ADMIN | `AuthorityTypeImpl`, 역할별 메인 `/guest,/user,/manager,/admin` |
| A07 | 게스트 Q&A | `GuestController` |
| A08 | 사용자 정보/비밀번호 변경 | `UserPreferencesController` `/userInfoSave,/passwordSave` |
| A09 | 쪽지(Note) 송수신/답장/삭제 | `UserNoteController` |
| A10 | 사용자 Q&A | `UserPreferencesController` `/qna*` |
| A11 | 사용자 SQL 파일 / Import·Export 파일 이력 | `UserPreferencesSqlFileController`, `UserPreferencesFileController` |
| A12 | 사용자 메인(접속 가능 DB 목록, 사용자 검색) | `UserMainController` `/user/connectionInfo,/searchUserList` |
| A13 | i18n 메시지 제공 | `MessageController` `/i18nMessage` |

## B. 관리자 (ADMIN)

| ID | 기능 | 기존 위치 |
| --- | --- | --- |
| B01 | DB 접속정보 목록/상세/저장/삭제/복사 | `AdminDbMgmtController` |
| B02 | 접속 테스트 / 풀 종료 / 풀 리셋 | `/dbConnectionCheck,/dbConnectionClose,/dbConnectionReset` |
| B03 | DB 비밀번호 조회 | `/dbPwView` |
| B04 | JDBC 드라이버 Provider 관리(업로드·검사) | `DriverProvierMgmtController` |
| B05 | 매니저 지정 / DB-매니저 매핑 | `ManagerMgmtController` |
| B06 | 에러 로그 조회 | `ErrorLogController` |
| B07 | 리포트 / 앱 환경 / 시스템 정보 | `AdminController` `/report,/appEnv,/systemInfo` |

## C. 매니저 (MANAGER)

| ID | 기능 | 기존 위치 |
| --- | --- | --- |
| C01 | 사용자 승인/차단/비번 초기화/DB 차단 | `UserMgmtController` |
| C02 | DB 그룹 / 그룹-DB / 그룹-사용자 매핑 | `DbGroupController` |
| C03 | 게시판 관리(글/댓글/파일) | `BoardMgmtController` |
| C04 | 용어집 관리 | `GlossaryController` |
| C05 | Q&A 답변 | `QnaController` |
| C06 | SQL 통계(일자/시간/사용자 순위), 로그 이력 | `SqlStatsController` |
| C07 | 실행 중 SQL 조회 및 취소 | `SqlStatsController` `/allExecuteList,/requestCancel,/executeSql` |
| C08 | DDL 백업 스케줄 | `DDLBackupMgmtController` |
| C09 | 데이터 백업 스케줄 | `DataBackupMgmtController` |
| C10 | 스케줄러(Quartz Job) 관리/이력 | `SchedulerMgmtController` |
| C11 | SQL Task 관리/실행/이력 | `TaskSqlMgmtController` |
| C12 | 데이터 이관 Task 관리/실행/이력 | `TaskDataMigMgmtController` |
| C13 | Task Job 관리 | `TaskJobMgmtController` |
| C14 | DB 비교(diff) | `DbDiffController`, `manager/dbCompareMgmt.jsp` |
| C15 | 커넥션 모니터 | `manager/connectionMonitor.jsp` (Controller 매핑 추가 확인 필요) |

## D. SQL 작업 화면 (database)

| ID | 기능 | 기존 위치 |
| --- | --- | --- |
| D01 | SQL 작업 화면 진입 / DB 정보 / 접속 탭 정보 | `DatabaseController` `/database,/dbInfo,/connTabInfo` |
| D02 | 서비스 메뉴(객체 유형) | `/database/serviceMenu` |
| D03 | DB 객체 목록(트리) | `/database/dbObjectList`, `_ui.dbSchemaObject` |
| D04 | 객체 메타데이터 | `/database/dbObjectMetadataList`, `_ui.dbObjectMetadata` |
| D05 | DDL 생성 | `/database/createDDL` |
| D06 | SQL 실행(다중 SQL, 파라미터, limit, 트랜잭션 commit/rollback) | `SQLController` `/sql/base/execute`, `SQLServiceImpl.sqlExecute` |
| D07 | SQL 실행 취소 | `/sql/base/requestCancel`, `/database/reqCancel`, `SqlExecuteManager.cancelStatementInfo` |
| D08 | SQL 포맷 | `/sql/base/format` |
| D09 | 결과 Export / 그리드 다운로드 | `/sql/base/dataExport,/gridDownload` |
| D10 | SQL 파일 저장/전체저장/목록/상세/삭제 | `SQLFileController` |
| D11 | SQL 파일 탭 상태 저장(여러 Editor 탭) | `/sql/file/sqlFileTab`, `VTSQL_SQLFILE_TAB` |
| D12 | DB 환경설정(일반/단축키/포맷/코드에디터/Export/컨텍스트메뉴/텍스트변환) | `DatabasePreferencesController` |
| D13 | 레이아웃 저장/복원/초기화 | `_ui.preferences.save({layoutConfig})`, `VTPREFERENCES` |
| D14 | 테이블 명세서 Export | `ExportController` `/specMain,/spec/tableExport` |
| D15 | DDL Export | `/ddlMain,/ddl/objInfo,/ddl/export` |
| D16 | 테이블 데이터 Export | `/tableDataExport,/downloadTableData` |
| D17 | 파일 Import (업로드/실행) | `FileImportExportController`, `DatabaseMenuController` `/fileImport` |
| D18 | 테이블 생성 유틸 / DDL 변환 | `DatabaseUtilsController` `/genTable,/tableDDLConvert`, `DatabaseSourceGenerateController` |
| D19 | SQL 템플릿 | `/database/utils/sqlTemplate` |
| D20 | 다중 DB SQL 실행 | `/database/utils/multiDbSqlExecute` |
| D21 | 테이블 컬럼 검색 | `/database/utils/tableColumnSearch` |
| D22 | DB 비교(사용자) | `/database/utils/diff` |
| D23 | 확장 상세보기 | `DatabaseExtensionMainController` `/detailView` |
| D24 | 용어집 / SQL 이력 패널(plugin) | `PluginController` `/plugin/glossary/search,/history/search` |
| D25 | 테마(dark/light), 찾기, undo/redo, 비교, 새 창 | 헤더 메뉴 `edit_*`, `search_find`, `tool_theme_*`, `file_newwin` |
| D26 | 게시판(DB별) | `BoardController` `/board/{...}` |
| D27 | 진행 정보 조회 | `ProgressInfoController` `/progress` |
| D28 | WebSocket 알림 | `WebSocketController`, STOMP |

## E. 공통

| ID | 기능 | 기존 위치 |
| --- | --- | --- |
| E01 | 파일 업로드/다운로드 | `FileUploadController`, `FileDownloadController`, `DownloadController` |
| E02 | 에러 페이지(401/403/404/500, DB 차단, 토큰 오류 등) | `ErrorController`, `common/error/*.jsp` |
| E03 | 배치 실행 이력 상세 | `DetailViewController` `/user/detail/batch/hist/{histSeq}` |
| E04 | 도움말 | `HelpController` |

## 확정 절차

이 목록은 Controller 매핑과 메뉴 정의 기반 1차 목록이다. 2단계 착수 전, 각 ID 별 JSP/JS 동작을 확인해 세부 기능(버튼 단위)을 07 매트릭스에 추가하고 목록을 확정한다.
