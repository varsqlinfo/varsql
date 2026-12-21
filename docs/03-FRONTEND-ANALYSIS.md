# 03. Frontend 분석 (AS-IS)

## 1. 기술 구성

- JSP 116개 + Apache Tiles (`resources/config/varsql-tiles.xml`), 역할별 템플릿(`admin/_templates`, `manager/_templates`, `user/_templates`, `database/_templates` 등).
- jQuery + jQuery UI, Vue 2(`vue.min.js`, `vue.varsql.js`)를 일부 화면에서 혼용, Handlebars 템플릿.
- 자체 UI 플러그인: `pub.grid.js`(7,009행, 결과 그리드), `pub.tab.js`(탭), `pub.tree.js`, `pub.splitter.js`, `pub.context.js`(컨텍스트 메뉴), `pub.autocomplete.js`, `pub.multiselect2.js`.
- 공통 JS: `varsql.web.js`(ajax·uri·유틸, 2,234행), `varsql.web.ui.js`(alert/popup 등), `varsql.db.api.js`, `varsql.db.conts.js`, `varsql.db.util.js`.
- SQL 작업 화면: `varsql.db.ui.js` (5,539행) — 전역 `_ui` 객체 하나에 전체 기능.
- WebSocket: SockJS + STOMP.
- Ajax: `VARSQL.req.ajax({url:{type:VARSQL.uri.database, url:'/dbObjectList'}, data})` 형태로 URI 타입별 prefix 를 붙인다(`varsql.db.ui.js` 내 39곳).

## 2. 화면 목록 → React 이전 대상

| 영역 | 기존 JSP | React 대상(안) |
| --- | --- | --- |
| 로그인/가입/비번 | `login/*.jsp`, `join/joinForm.jsp` | `pages/auth/*` |
| 설치 | `setup/setup.jsp` | `pages/setup` |
| 사용자 메인 | `user/userMain.jsp` (접속 DB 목록, iframe 으로 SQL 화면 로드 — `top.userMain` 참조) | `pages/user/main` (탭형 DB 작업 영역) |
| 사용자 설정 | `user/preferences/{general,password,noteMgmt,qna,sqlFile,fileImportList,fileExportList}.jsp` | `pages/user/preferences/*` |
| SQL 작업 | `database/_templates/{main,header,left,hiddenElement}.jsp` + `varsql.db.ui.js` | `pages/database/workspace` + varsql-layout |
| DB 환경설정 | `database/setting/*.jsp` (6종) | `pages/database/settings/*` (Dialog) |
| DB 도구 | `database/tools/export/{ddlMain,specMain,tableDataExport}.jsp` | `pages/database/tools/*` |
| DB 유틸 | `database/utils/{genTable,tableDDLConvert,multiDbSqlExecute,tableColumnSearch,diff}.jsp` | `pages/database/utils/*` (multiDbSqlExecute 는 varsql-layout 사용) |
| 확장 상세 | `database/extensions/detailView.jsp` | `pages/database/extensions/detail-view` (varsql-layout 사용) |
| 파일 Import | `database/menu/file/fileImport.jsp` | Dialog |
| 관리자 | `admin/{databaseMgmt,databaseManagerMgmt,driverMgmt,errorlogMgmt,managerMgmt,report}.jsp`, `admin/env/*` | `pages/admin/*` |
| 매니저 | `manager/{userMgmt,glossaryMgmt,qnaMgmt,dbCompareMgmt,connectionMonitor}.jsp`, `manager/group/*`, `manager/log/*`, `manager/scheduler/*`, `manager/task/*`, `manager/board/*` | `pages/manager/*` |
| 게시판 | `app/board/*.jsp` | `pages/board/*` |
| 게스트 | `guest/guestMain.jsp` | `pages/guest` |
| 에러 | `common/error/*.jsp` (14종) | `pages/error/*` + 공통 오류 처리 |
| 도움말 | `common/help/mainHelp.jsp` | `pages/help` |

## 3. SQL 작업 화면 구조 (`varsql.db.ui.js`)

| 모듈 | 행 | 역할 |
| --- | --- | --- |
| `ALL_COMPONENT_INFO` | 106 | 레이아웃 패널 레지스트리 |
| `_ui.pluginProxy`, `addDbServiceObject` | 245~ | 확장 포인트 |
| `_ui.initContextMenu` | 355 | 컨텍스트 메뉴 |
| `_ui.headerMenu` | 392 | 상단 메뉴 (아래 목록) |
| `_ui.preferences` | 832 | 화면 설정 저장(레이아웃 포함) |
| `_ui.layout` | 854 | Golden Layout (05 문서) |
| `_ui.dbSchemaObject` | 1184 | DB 객체 트리/목록, 객체 유형 탭 |
| `_ui.dbObjectMetadata` | 2037 | 메타 탭, DDL |
| `_ui.SQL` | 2937 | Editor, SQL 파일 탭(`$.pubTab`), 실행, 파라미터, 찾기, 변환, 쪽지 |
| `_ui.sqlDataArea` | 4369 | 결과 그리드/메시지 |
| `glossary`, `history` plugin | 4830, 4933 | 동적 패널 |
| `_ui.progress`, `_ui.text` | 5040, 5070 | 진행 표시, 텍스트 |

헤더 메뉴(`database/_templates/header.jsp` `data-menu-item`): `file_new, file_save, file_allsave, file_close, file_import, file_export, file_newwin, edit_undo, edit_redo, edit_compare, search_find, tool_setting, tool_layout(초기화), tool_theme_dark/light, tool_show_glossary/history, tool_export_ddl/spec/tableData, tool_import, tool_diff, tool_utils_{gentable,tableddlconvert,multidbsqlexecute,tablecolumnsearch}, help_{dbinfo,help,info}`.

## 4. 화면 간 데이터 전달

- 사용자 메인(`userMain.jsp`)이 SQL 작업 화면을 iframe 으로 열고 자식이 `top.userMain` 을 호출한다(`varsql.db.ui.js` `_$userMain`).
- 유틸/Export 는 `VARSQLUI.popup.open(url?conuid=...)` 으로 별도 창을 연다.
- 공통 식별자 `conuid`(접속 UID)가 화면 간 키다.

## 5. 추가 분석 필요

- `user/userMain.jsp` 의 다중 DB 탭/iframe 동작 상세
- SQL Editor 구현체(CodeMirror 여부와 버전) 및 단축키 설정 연동
- `pub.grid.js` 의 결과 그리드 기능(편집/복사/정렬 등) → `@daracl/grid` 대응 기능표
