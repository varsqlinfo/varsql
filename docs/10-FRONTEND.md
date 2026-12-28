# 10. React 화면 (`frontend/`)

JSP 화면을 대체하는 React + TypeScript 화면이다. 백엔드는 09 문서의 REST API(`{컨텍스트}/api/**`)만 사용한다.
기존 JSP / Golden Layout 소스를 복사하지 않고 이 폴더에 새로 작성했다. 기존 JSP 소스(`backend/varsql-web/src/main/webapp`)는 2026-12-23 에 저장소에서 지웠다(git 이력에는 남아 있다).

## 1. 구성

| 항목 | 선택 | 비고 |
|---|---|---|
| 런타임 | React 19, TypeScript 5.9 (strict) | TS 7 은 typescript-eslint peer 범위 밖이라 5.9 고정 |
| 빌드 | Vite 8 (`@vitejs/plugin-react`), pnpm 12 | `pnpm-workspace.yaml` 에 `saveExact`, 빌드 허용(esbuild) |
| 라우팅 / 상태 | react-router 8, zustand 5 | |
| HTTP | axios | `{header, body}` 응답을 `unwrapApiResult` 로 풀고 실패는 `ApiError` |
| UI | Tailwind 4 + shadcn 방식 컴포넌트(`common/components/ui`), lucide-react, sonner | shadcn-admin 규칙, 다크 테마 |
| 그리드 | `@daracl/grid`, `@daracl/grid-react` | 로컬 소스(`F:\09.opensource\daracl\ui-grid`)를 `pnpm pack` 한 tgz |
| 레이아웃 | `@daracl/layout` | Golden Layout 대체. 로컬 소스(`F:\09.opensource\daracl\ui-layout`)를 pack 한 tgz |
| SQL 편집기 | monaco-editor 0.58 + `@monaco-editor/react` | CDN 을 쓰지 않고 번들에 포함(`common/components/SqlEditor/monaco.ts`) |
| 테스트 | vitest 5 + happy-dom + Testing Library | `tests/` |
| lint | eslint 10 + `@daracl/lint-config` | varhub 와 같은 규칙 |

### 1.1 경로
- 화면: `{컨텍스트}/app/` (`VITE_PUBLIC_PATH=/varsql/app/`). 기존 JSP 경로(`/login`, `/user`, `/database` …)와 겹치지 않게 분리했다.
- API: `VITE_BASE_URL=/varsql/api`. 로그인(`/login_check`), 로그아웃(`/logout`)은 컨텍스트 경로 기준(`getContextUrl`).
- CSRF: 백엔드 쿠키 `varsql_ct` 값을 같은 이름의 헤더로 보낸다. 모든 요청에 `X-Requested-With: XMLHttpRequest` (백엔드가 JSON 오류 응답을 주는 조건).

### 1.2 폴더
```
frontend/
  vendor/                  로컬 라이브러리 tgz (daracl-grid, daracl-grid-react, daracl-layout)
  src/
    http/                  axios 래퍼(request, toForm), 응답 형식(api-result)
    stores/user.ts         로그인 사용자 / 권한, 인증 오류(401·440) 처리
    router/                라우트, 로그인·권한 가드
    layouts/MainLayout.tsx 상단 바(사용자, 테마, 로그아웃)
    common/                ui 컴포넌트, 유틸(context-path, html, sql, uid), 메시지
    pages/
      login/               로그인
      user/main/           DB 목록 + DB 탭(열린 탭은 유지)
      database/workspace/  SQL 작업 화면(@daracl/layout 패널: 객체, 메타 정보, SQL, 결과)
      guest/               승인 대기 안내
      error/               404
  tests/                   단위 / 화면 테스트
```

## 2. 개발 실행

저장소 구조: `backend/`(Gradle 루트: varsql-core, varsql-web, gradle, libs, helpers, jdbcDriver) + `frontend/`(React). 개발용 설치 폴더는 `backend/build/dev-*`.

백엔드(설치 경로는 `~/.varsql` 이 아닌 개발용 경로를 쓴다 — 사용자 데이터 보호):
```bash
cd backend
./gradlew :varsql-web:bootWar
# Git Bash 에서는 /varsql 인자가 Windows 경로로 바뀌지 않도록 MSYS_NO_PATHCONV=1
MSYS_NO_PATHCONV=1 java \
  -Dcom.varsql.resource.root=F:/02.varsql/03.source/varsql/backend/build/dev-varsql-home \
  -Dvarsql.quartz.config.disable=Y -Dfile.encoding=UTF-8 \
  -jar varsql-web/build/libs/varsql2.0.0.war \
  --server.port=12346 --server.servlet.context-path=/varsql
```
- 설치 전이면 설치 모드로 뜬다. `POST /api/setup/install` (예제 DB 포함 `useTestDb=Y`)로 설치한 뒤 다시 띄운다.
- `bootRun` 은 devtools 재시작 클래스로더 때문에 DB 를 열 때 `ConnectionInfoManager$FactoryHolder` 초기화 오류가 난다
  (core 의 Reflections 탐색이 `ConnectionInfoManager.class.getClassLoader()` 기준이라 web 의 DAO 를 다른 클래스로더로 만든다).
  core 는 바꾸지 않고, 개발 확인은 devtools 가 없는 war 로 한다. 운영 war / Docker 는 영향 없음.

화면:
```bash
cd frontend
pnpm install
VITE_PROXY_TARGET=http://localhost:12346 pnpm dev   # http://localhost:5334/varsql/app/
```
- 개발 서버는 `{컨텍스트}/api`, `/login_check`, `/logout`, `/i18nMessage`, `/invalidLogin` 을 백엔드로 프록시한다.

검사:
```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

### 2.1 로컬 라이브러리 갱신
원본 저장소는 수정하지 않고 pack 결과만 `vendor/` 에 둔다.
```bash
cd F:/09.opensource/daracl/ui-grid && pnpm build && pnpm pack --pack-destination <varsql>/frontend/vendor
cd F:/09.opensource/daracl/ui-grid-react && pnpm build && pnpm pack --pack-destination <varsql>/frontend/vendor
cd F:/09.opensource/daracl/ui-layout && pnpm build && pnpm pack --pack-destination <varsql>/frontend/vendor
cd <varsql>/frontend && pnpm install
```
버전이 바뀌면 `package.json` 과 `pnpm-workspace.yaml` 의 `overrides` 파일명을 함께 바꾼다.

## 3. 구현 / 검증 현황

브라우저 확인(Chrome, 실제 백엔드 war + 예제 testdb(H2 2.5.252)):

| 기능 | 상태 |
|---|---|
| 로그인 / 로그인 유지 / 로그인 실패 메시지 | 완료 |
| 비로그인 접근 → 로그인 화면, 로그인 후 원래 경로 | 완료 |
| 권한별 첫 화면(GUEST → `/guest`, 그 외 → `/user`) | 완료 |
| 로그아웃 | 완료 |
| DB 목록, DB 탭 열기 / 닫기(열린 탭 상태 유지) | 완료 |
| 객체 유형 선택, 목록, 이름 검색, 새로고침 | 완료 |
| 객체 선택 → 메타 정보(컬럼) 그리드 | 완료 |
| 객체 더블클릭 → 편집기에 이름 넣기 | 완료 |
| SQL 실행(Ctrl+Enter, 선택 영역 / 전체), 결과 그리드 | 완료 |
| 오류 메시지 표시, 오류 문장 위치 표시 | 완료 (아래 3.1) |
| SQL 포맷(서버, Shift+Alt+F / 버튼) | 완료 |
| 실행 취소 | 화면 / 단위 테스트만. 오래 걸리는 SQL 로 실제 취소 확인 필요 |
| 회원 가입(`/join`): 입력 검증, 아이디 / 이메일 중복 확인, 가입 후 자동 로그인 | 완료 |
| 비밀번호 찾기(`/lost-password`): MANAGER 모드 안내 / EMAIL 모드 메일 발송 | MANAGER 모드 완료. EMAIL 모드는 메일 서버가 없어 단위 테스트만 |
| 비밀번호 재설정(`/reset-password?token=`): 토큰 확인, 새 비밀번호 | 잘못된 토큰 안내 확인. 정상 토큰은 메일 서버가 필요해 단위 테스트만 |
| 설치(`/setup`): 시작(설치 경로, 화면 언어) → 관리자 계정 → 사이트 설정 → 로그인 보안(추가 인증 OTP 사용 여부, 기본 사용 안 함) → 예제 DB → 확인 → 설치(진행 막대 + 단계 표시, `GET /api/setup/install/progress` 를 1초마다 읽음) → 완료 안내(다음 할 일, 다시 시작 확인). AI 기본 데이터는 묻지 않고 항상 넣는다. 왼쪽 단계 목록으로 지나온 단계를 오가고, 확인 단계의 수정 버튼으로 해당 단계로 간다. 입력을 벗어나면 그 항목만 검사하고 비밀번호 규칙 충족 여부를 보여 준다 | 완료 (war + 빈 설치 경로 `build/dev-varsql-setup-home3` / `home4` 에서 설치 → 재기동 후 로그인, testdb 등록, 설치 중 진행 표시 확인. 2026-12-22) |
| 설치 전 접근(로그인 등) → `/setup`, 설치된 서버의 `/setup` → 안내 | 완료 |

| 사용자 환경설정(`/user/preferences/**`): 일반(사용자 정보), 비밀번호 | 완료 |
| 쪽지: 받은 / 보낸 쪽지, 제목 검색, 읽음 표시, 답장 / 답장 목록, 선택 삭제, 배치 알림 쪽지 실행 정보 / 결과 보기 | 완료 (배치 알림은 단위 테스트만) |
| 문의(QnA): 사용자(`/user/preferences/qna`), 승인 대기 사용자(`/guest`) | 완료 |
| SQL 파일: DB 별 목록, 검색, 내용 보기(읽기 전용 Monaco), 선택 삭제 | 완료 |
| 가져온 / 내보낸 파일: DB 별 목록, 내려받기, zip 항목 보기 / 항목 내용, 일반 파일 내용, 선택 삭제 | 내보낸 파일 완료. 가져온 파일은 가져오기 화면이 아직 없어 빈 목록과 단위 테스트만 |
| 상단 `환경설정` 링크(GUEST 제외). SQL 작업 화면에서는 새 탭으로 열어 DB 탭을 유지(기존 동작) | 완료 |

| 상단 쪽지 알림: 읽지 않은 쪽지 수, 목록, 열면 읽음 표시 + 상세 / 답장, 쪽지함 열기. 실시간 알림(새 쪽지, 사용자 차단 → 로그아웃, DB 차단 → 목록 / 탭에서 빼기) | 완료 (DB 차단은 단위 동작만, 관리 화면이 아직 없어 브라우저 확인 못 함) |
| 쪽지 보내기: SQL 편집기 `보내기`(선택 영역 또는 전체 SQL), 받는 사람 검색 / 추가 / 빼기 | 완료 |

| SQL 파일 탭: 열린 탭 / 순서 / 마지막 탭 / 커서 복원, 새 파일, 저장(Ctrl+S), 모두 저장(Ctrl+Shift+S), 이름 바꾸기, 닫기 / 다른 탭 닫기 / 모두 닫기(저장 안 한 변경은 저장 / 버리기 / 취소 선택), 순서 바꾸기(끌기, Ctrl+Shift+← →, 탭 메뉴), 파일 목록(검색, 열기, 이름 바꾸기, 삭제). 탭마다 편집기 모델을 따로 두어 되돌리기 기록 유지. 저장 안 한 변경이 있으면 창을 닫을 때 묻는다 | 완료 |
| SQL 파라미터: 파라미터 영역(이름 / 값 줄 추가·빼기, `{}` 버튼으로 열고 닫기), 파일마다 저장(`sqlParam`, 기존 형식), 값 변경도 저장 안 됨 표시. 실행 전 SQL 의 `#{이름}` / `${이름}`(주석 제외, `mode=` 같은 속성 제외) 중 줄이 없는 이름이 있으면 줄을 만들고 영역을 열어 값 입력으로 초점을 옮기며 실행하지 않는다(기존 sqlParamCheck). 실행 시 `sqlParam` 전송 | 완료 |
| 탭별 결과 영역: 결과 / 오류 / 오류 줄 표시가 SQL 파일 탭을 따라간다. 실행 중 다른 탭으로 옮겨도 결과는 실행한 탭에 남고, 탭을 닫으면 그 결과를 버린다 | 완료 |

| 작업 화면 상단 메뉴(파일 / 편집 / 찾기 / 도구 / 설정): 새 파일, 파일 목록, 저장, 모두 저장, 파일 가져오기(SQL / JSON / XML), 새 창, 실행 취소 / 다시 실행, 실행, 포맷, 찾기 / 바꾸기 | 완료 |
| 내보내기: 테이블 명세서(엑셀, 마지막 설정 복원), DDL(객체 유형별), 테이블 데이터(zip, 조건 / 최대 행 / 문자셋) | 완료 (응답 파일은 curl 로 확인) |
| 유틸: 테이블 생성 SQL 만들기, 테이블 DDL 변환, 테이블 컬럼 찾기(* ? 와일드카드), 여러 DB 에 SQL 실행 | 완료 |
| 패널: 용어집, SQL 이력(두 번 누르면 편집기에 넣기), 게시판. 소스는 `workspace/plugins/<모듈>/`(glossary, history, board), 도구 > 컴포넌트보기에서 연다 | 완료 |
| 객체 메뉴(오른쪽 클릭 / Shift+F10): 이름 넣기, SELECT / INSERT / UPDATE / DELETE 넣기, 데이터 내보내기, 새로고침 | 완료 |
| 결과 내려받기(CSV / JSON / XML / Excel) | 완료 |
| 레이아웃 저장 / 초기화: `main.database.setting` 의 새 속성 `varsqlLayoutConfig` 에 저장. 기존 `layoutConfig`(Golden Layout)는 읽어서 변환만 하고 지우거나 덮어쓰지 않는다. 기본 4 패널은 닫을 수 없다 | 완료 |
| 설정(도구 → 설정. 코드 생성 설정: 메뉴 트리 / 템플릿 편집 / 결과 확인 / 가져오기 / 내보내기, Editor 설정: SQL 편집기 글꼴 / 탭 / 화면 표시), DB 정보 | 완료 |
| 매니저 화면 / 관리자 화면 | 완료 |
| 매니저 / 관리자 목록 grid: 제목이나 이름 열만 링크로 누를 수 있다(ListGrid rowClickFields, 값이 빈 칸은 제외). DB 관리 · DB 매니저(DB 이름), JDBC 제공자(이름), 에러 로그(오류 메시지), DB 그룹(그룹 이름), 게시판 · Q&A(제목), 용어집(용어), Task · Job(이름), SQL 로그(SQL), SQL 통계 표(항목), 실행 이력(메시지), 사용자 관리(아이디) | 완료 |
| 목록 grid 상태 열 배경색: @daracl/grid 필드 옵션 cellClassName 으로 grid 가 제공하는 색 class(dg-success / dg-info / dg-warning / dg-danger / dg-secondary)를 준다(src/common/components/grid/status.ts statusCell). 마우스 올림 / 선택 / 테마 / Excel · PDF 내보내기 색은 grid 가 처리. DB 상태(사용 중 / 중지 / 종료), 사용자 승인 · 차단, 사용자 DB 사용(가능 / 차단), Q&A 답변(완료 / 대기), SQL 로그 결과(성공 / 실패), Task 사용(Y / N), Job 상태(Quartz), 백업 실행 이력 상태. DB 비교 컬럼 그리드도 같은 방식(다른 값 dg-warning, 한쪽에만 있는 컬럼 dg-danger) | 완료 |
| 폼 드롭다운: @daracl/form 이 맨 앞에 "선택"(빈 값)을 넣으므로 화면에서 빈 값 항목을 따로 넣지 않는다 | 완료 |
| 사용자 관리: 목록에서 아이디 열만 링크(ListGrid rowClickFields, varsql-link-cell). 누르면 오른쪽에 사용자 정보 표(아이디, 이름, 메일, 회사 / 부서, 권한, 상태, 가입일, 설명)와 차단 버튼, 그 아래 DB 그룹(그룹, 설명, 빼기)과 사용할 수 있는 DB(사용, 차단 / 해제) | 완료 |
| 게시판 편집기: HugeRTE(MIT, @hugerte/hugerte-react)를 CDN 없이 번들(별도 hugerte chunk, 처음 열 때 읽음). 글쓰기는 전체 도구, 댓글 / 답글 / 댓글 고치기는 작은 편집기. 새 글은 HTML 로 저장하고 이전 markdown 글은 그대로 보여 주며 고칠 때 HTML 로 바꾼다. 보여 줄 때 DOMPurify 로 서버 jsoup Safelist 와 같은 태그만 남긴다(style 속성 없음 → 밑줄 u, 취소선 strike 태그). 다크 모드면 oxide-dark 스킨 | 완료 |
| 게시판 관리: 왼쪽 글 목록 그리드(DB 선택, 제목 / 내용 검색, 글쓰기, 공지 / 댓글 수 표시), 오른쪽에 고른 글 상세(본문, 첨부, 댓글, 고치기 / 삭제)와 글쓰기. 상세 / 쓰기는 작업 화면 게시판과 같은 `ArticleDetail` / `ArticleWrite`(BoardPanel.tsx) | 완료 |
| DB 비교(기존 dbCompareMgmt 동작): 원천 / 대상 DB + 스키마(기본 스키마 → 원천과 같은 이름), 객체 유형, 좌우 객체 목록 그리드(줄 번호, [검색 수/전체 수], 스크롤 동기화), 이름 / 설명 검색, Compare view, 대소문자 무시, Select compare(이름이 다른 두 객체), Reverse compare, 비교결과(상태별 타일 = 다름 / 대상에 없음 / 원천에 없음 / 동일, 누르면 거르기 + 비율 막대 + 객체별 결과, 펼치면 다른 점 표, 이름 누르면 상세), 결과 다운로드 HTML / Excel / PDF(`dbCompareReport.ts`, PDF 는 pdfkit + @daracl/grid 의 NotoSansKR 글꼴, 받을 때만 불러옴 `dbComparePdf.ts`, Excel 은 `common/utils/xlsx.ts`), 상세: 테이블은 좌우 컬럼 그리드(다른 칸 강조, 빈 행 -----, 대상에만 있는 컬럼 분홍), 그 밖에는 DDL diff, 좌우 나누기 막대. 규칙은 `pages/manager/dbCompare.ts` | 완료 |
| 배포: war 가 `frontend/dist` 를 `{컨텍스트}/app/**` 로 제공(SPA fallback) | 완료 |

자동 테스트: 49 파일 211건(happy-dom 에서 DOMPurify 검사 2건 건너뜀, 브라우저에서 확인) (응답 형식, axios CSRF/오류, 작업 화면 store, 로그인, 문장 분리, 오류 줄 변환, 입력 검증, 가입, 비밀번호, 설치, 라우트 가드, 마크다운, 매니저 / 관리자 로직, 작업 화면 도구 / 레이아웃 저장, 상단 사용자 메뉴 / 왼쪽 메뉴 / 반응형, daracl grid / form 래퍼, SQL 통계 차트 옵션, cron 검사, 결과 로그, 텍스트 변환 / 사용자 템플릿).

### 3.0.2 대화상자 / 실시간 알림
- `ui/dialog`: 모달(Esc / 바깥 클릭 닫기, Tab 초점 가둠, 닫으면 이전 초점 복귀).
- `common/ws/stomp`: 라이브러리 없는 최소 STOMP 1.2 클라이언트(SockJS 엔드포인트의 `/websocket` 경로로 일반 WebSocket 접속, 끊기면 5초 뒤 다시 연결). `useUserRealtime` 이 MainLayout 에서 로그인 사용자 알림을 구독한다.
- 개발 서버는 `{컨텍스트}/ws` 를 WebSocket 프록시한다(vite.config.ts).

### 3.0.1 목록 화면 공통
- `common/hooks/usePagedList`(검색어 입력과 실제 검색 값 분리, 조건이 바뀌면 1페이지), `useSelection`(체크 선택), `common/components/Paginator`, `ui/table`.
- 삭제 등 되돌릴 수 없는 작업은 `confirmDialog()`(`ConfirmHost`, 초점은 취소 버튼). 브라우저 `confirm` 은 쓰지 않는다.
- 파일 / SQL 내용 보기는 `LazyCodeViewer`(Monaco 를 처음 쓸 때 불러옴, sql / xml 강조).

### 3.0.3 매니저 / 관리자 목록과 입력(@daracl/grid, @daracl/form)
- 목록은 `common/components/grid/ListGrid`(@daracl/grid-react). 위쪽 grid toolbar 에 조건(dropdown), 검색, 한 페이지 건수, 버튼을 둔다. 서버 목록은 `load(PageQuery)` 로 서버 페이지(page / pageSize / searchValue), 화면 목록은 `items` + `onSearch`.
  - 버튼 열은 `renderer: { type: 'button' }` + `onCellButton(열 이름, 행)`(버튼 열을 눌러도 줄 선택 이벤트는 부르지 않는다). 줄 선택은 `onRowClick`.
  - grid-react 는 옵션을 값으로 비교하므로 콜백은 ref 로 연결한다(옵션 모양이 바뀔 때만 grid 를 다시 만든다). toolbar 버튼은 늘 눌리고, 고른 줄이 없으면 안내 toast.
  - toolbar 가 없는 grid 에서 `getToolbarValues()` 를 부르면 오류가 나므로 래퍼가 막는다.
- 입력은 `common/components/form/DaraFormView`(@daracl/form). `validate()` 는 오류를 필드 아래에 보이고 첫 필드로 초점을 옮긴 뒤 null. 조건에 따라 필드가 바뀌면(URL 직접 입력, 경로 방식 등) 필드 목록을 바꾸고 래퍼가 값을 유지한 채 다시 만든다. 코드로 값을 넣는 동안의 onChange 는 무시한다(DatabasesPage / DriversPage 의 `syncing`).
  - daracl form 은 input name 앞에 `df_` 를 붙인다. 초점 이동은 `focus(name)` 을 쓴다.
  - 사용자 정의 검사는 field `validator(field, value)` 가 `{ message }` 를 돌려주면 오류(예: cron).
- form 으로 나타내기 어려운 부분은 React 로 둔다: 두 목록 옮기기(TransferList), 파라미터 행 편집, 데이터 Mig 원본 / 대상 설정, 백업 스키마 / 테이블 고르기, jar 파일 올리기, SQL 통계 막대 그래프, 게시판(사용자 화면과 같은 BoardPanel).
- 의존성: `@daracl/form@0.0.33`, `@daracl/core@0.0.15`, `@daracl/datetimepicker@0.0.21`, `@daracl/toast@0.0.14`. form 이 요구하는 datetimepicker ^0.0.19 / toast ^0.0.10 은 옛 core 를 요구해 함께 맞출 수 없어 peer 경고가 난다(동작에는 문제 없음).

### 3.0 로그인 전 화면 규칙
- 화면: `layouts/AuthLayout`(제목, 설명, 하단 링크) + `FormAlert`(오류 `role=alert`, 안내 `role=status`), 입력 칸은 `common/components/form/FormField`(라벨, 필수 `*`, 오류 / 도움말을 `aria-describedby` 로 연결).
- 입력 검증은 `common/utils/validate.ts` 로 화면에서 먼저 하고, 서버 422(`body.item` 필드) / 409(중복) 응답도 해당 칸 오류로 보여 준다. 규칙은 기존 JSP 와 같다(가입: 아이디 3~100, 비밀번호 4자 이상·아이디와 다름 / 설치: 관리자 비밀번호 3자 이상·숫자와 문자 포함).
- 로그인 화면의 "비밀번호를 잊으셨나요?" 는 `reset-mode` 가 EMAIL 일 때만 보인다. "회원가입" 은 항상 보인다.
- 설치 모드: `/api/auth/me` 가 412(`app.setup.required`)이면 사용자 상태가 `setup` 이 되고 라우트 가드가 `/setup` 으로 보낸다.

### 3.1 SQL 실행 동작 (기존 엔진 그대로)
- 여러 문장을 실행하면 **첫 조회(그리드) 결과에서 멈춘다** (`SQLServiceImpl` 의 `break`, master 와 같음). 결과 탭은 그 전까지의 변경 문장 결과와 첫 조회 결과다.
- 오류 응답의 `body.metadata.errorLine` 은 편집기 줄이 아니라 **오류가 난 문장 순번(0부터)** 이다. 화면은 실행한 범위(선택 영역 시작 줄)와 `;` 분리(문자열·주석 안의 `;` 제외)로 실제 줄을 구해 표시한다.
- 백엔드 오류 메시지는 HTML escape 되어 온다. 화면은 알려진 엔티티만 텍스트로 되돌려 텍스트 노드로 출력한다(마크업 해석 없음).
- 결과 `delay` 는 초 단위다.

### 3.2 화면 틀 / 동작(기존 화면과 같은 방식)
- 상단 사용자 이름을 누르면 드롭다운: 화면(사용자 화면 / 매니저 / 관리자, 권한으로 갈 수 있는 화면이 2개 이상일 때만, 현재 화면 표시), 환경설정, 테마, 로그아웃. SQL 작업 화면(`/user`)에서는 다른 화면을 새 탭으로 연다(기존 popup_yn=y). 키보드 ↑ ↓ Home End Esc.
- 매니저 / 관리자 / 환경설정 왼쪽 메뉴: 그룹 접기 / 펼치기(현재 화면이 속한 그룹은 자동으로 펼침), 메뉴 전체를 아이콘만 보이게 접기. 상태는 `localStorage` `varsql.sidemenu.{메뉴 이름}`.
- 스크롤 막대는 8px(편집기 10px)로 얇게.
- 너비 1024px 이상은 데스크톱 화면 그대로. 1024px 미만에서만 반응형: 왼쪽 메뉴와 DB 목록은 `메뉴` / `DB 목록` 버튼으로 여는 서랍(Esc / 바깥 / 메뉴 선택 시 닫힘), 640px 미만은 상단 사용자 이름을 숨긴다.

### 3.0.4 SQL 통계 차트, SQL 로그, 실행 주기, SQL 결과 탭

- SQL 통계(`manager/stats/sql`): Apache ECharts 6(모듈 import, `common/components/chart/EChart.tsx`). 날짜별 세로 막대(조회 기간의 빈 날은 0) + 명령 유형 / 사용자 순위 가로 막대. 한 계열 색은 파랑(밝은 #257de0 / 어두운 #338ced), 글자는 글자 색, 막대 두께 24px 이하. 막대를 누르면 그 날짜 / 유형으로 좁히고, 카드마다 "표로 보기"(그리드) 전환이 있다. 어두운 화면은 `useDarkMode` 로 색을 바꾼다. vite `manualChunks` 로 `echarts` 청크를 나눈다.
- SQL 로그(`manager/stats/logs`): 왼쪽 그리드, 오른쪽 상세(사용자, IP, 시간, 실행 SQL, 오류).
- 실행 주기(데이터 / DDL 백업, Task Job): `@daracl/cron-builder`(Quartz) 대화상자 `pages/manager/CronBuilderDialog.tsx`. 입력 칸 옆 "주기 설정" 버튼. 다음 실행 시각은 서버 `GET /api/manager/jobs/cron-preview?expression=&count=`(`CronPreviewUtils`, `org.quartz.CronExpression`)가 검사해 준다. 패키지는 `frontend/vendor/daracl-cron-builder-0.0.2.tgz`(원본 `F:\09.opensource\daracl\ui-cron-builder` 에서 `pnpm pack`, 바꾸면 다시 pack 후 `pnpm install`).
- SQL 실행 결과 패널: "결과 / 컬럼 / 로그" 탭(기존 화면과 같음). 결과 그리드 헤더의 help(▲)에 마우스를 올리면 컬럼 타입, 누르면 컬럼 이름을 SQL 편집기 커서 위치에 넣는다. 컬럼 탭은 이름 / DB 타입 / 분류, 행을 두 번 누르면 이름을 넣는다. 로그 탭은 문장별 성공 / 실패를 최근 것부터 최대 300줄(작업 공간마다), 오류나 메시지 결과면 실행 후 로그 탭으로 바뀐다.

### 3.0.5 사용자 템플릿(JEXL): 텍스트 변환, 객체 메뉴 템플릿

- 2026-12-20 에 handlebars 를 빼고 JEXL(JXLT) 로 바꿨다. 템플릿은 서버에서 실행한다(`apis/tools.ts` 의 `renderTemplate` → `/utils/template-render`). 문법은 `${식}`, 줄 맨 앞 `$$` 스크립트 줄, 헬퍼는 `h:` 네임스페이스(camelCase, pascalCase, upperCase, lowerCase, capitalize, bind, quote, join, names, sep, addChar, isPk, pkColumns, pkExcludeColumns, excludeColumns, javaType).
- `common/utils/template.ts`: 결과 형식과 이전(handlebars) 템플릿 판별 `isLegacyTemplate`. 이전 템플릿은 실행하지 않고 "기본값으로" 를 안내한다.
- 도움말: `tools/TemplateHelpDialog.tsx`(문법, 코드 생성, 텍스트 변환, 헬퍼, 동적 SQL). DB 설정과 텍스트 변환 창에서 연다. 편집기 언어는 `jexl-template`(`SqlEditor/jexlTemplate.ts`).
- SQL 파라미터 이름(`sqlParamNames`): `#{}`, `{{if}}/{{when}}` 조건 변수, foreach collection, @fn 인자를 모은다(foreach item 은 뺀다).
- 텍스트 변환: SQL 편집기 툴바 "텍스트 변환". 선택한 텍스트를 나누는 문자(줄바꿈 / 탭 / 쉼표 / 공백)로 나눠 템플릿(`datas[].text`, `items`)에 넣는다. 템플릿 목록은 DB 설정 `main.converttext.sqleditor`.
- 객체 메뉴 템플릿: 객체(테이블 / 뷰) 우클릭 메뉴에 DB 설정 `main.contextmenu.serviceobject` 의 그룹과 템플릿이 붙는다. 기본 템플릿 결과는 서버 테스트(`UserTemplateFactoryTest`)가 확인한다.
- 우클릭 메뉴(ContextMenu)는 body 에 portal 로 그리고 실제 크기로 위치를 맞춘다(길면 메뉴 안 스크롤).

- 설정(작업 화면 메뉴 도구 → 설정, 대화상자 제목 "설정", `tools/DbPreferencesDialog.tsx`): 기존 database/preferences 화면처럼 왼쪽 메뉴와 설정 내용으로 나눴다.
  - 코드 생성 설정(기존 contextMenuSetting.jsp): 메뉴 / 하위 메뉴 트리(추가, 삭제, 위 / 아래 이동), 하위 메뉴 이름과 보기 방식(편집기에 넣기 / 결과 창), 템플릿 편집기(Monaco jexl-template), 예제 테이블(test_table)로 결과 확인(서버 실행, 400ms 뒤 미리 보기, 오류는 줄 / 열과 함께). 적용 전에 이름 누락과 템플릿 오류를 확인하고 그 항목을 연다. 기본값으로, 가져오기(JSON 파일. 기존 화면은 버튼만 있고 동작하지 않았다), 내보내기(contextmenu-template.json), 적용. 적용하지 않은 변경이 있으면 닫거나 메뉴를 바꿀 때 묻는다. 도움말은 새 JEXL 도움말 창(TemplateHelpDialog)을 연다.
  - 저장 형식은 기존과 같고, 화면이 모르는 속성도 그대로 저장한다(`contextMenuSettings.ts`).
  - 왼쪽 메뉴 구성(2026-12-24): 코드 생성 설정 / Editor 설정(묶음: 기본 설정, 단축키 설정) / SQL 포맷 설정. Editor 설정은 눌러서 하위 메뉴를 열고 닫는다(`aria-expanded`, 처음에는 닫힘). 아래 "Editor 설정" 항목이 메뉴의 "기본 설정" 이다.
  - Editor 설정(`tools/EditorSettingsSection.tsx`, 모델 `tools/editorSettings.ts`): 입력은 ui-form(`DaraFormView`)으로 그린다. SQL 편집기의 글꼴(select, 맨 앞 "기본 글꼴") / 글자 크기(number 렌더러, 8~40), 탭 크기(2 / 4 / 8) / 탭 키 입력(공백, 탭 문자), 공백 문자 표시, 줄 번호, 자동 줄바꿈 / 미니맵의 처음 상태. 설정 키 `main.sqleditor.setting`(VTPREFERENCES, 접속 DB + 사용자 단위)에 JSON 으로 저장하고, 적용하면 열려 있는 편집기에 바로 반영한다(`useEditorSettings`). 값이 없으면 이전 편집기 동작과 같은 기본값을 쓴다.
  - 단축키 설정(`tools/ShortcutSettingsSection.tsx`, 모델 `tools/shortcutSettings.ts`, 2026-12-24): SQL 편집기 명령 6개(실행, 실행 중인 SQL 취소, 실행계획, 포맷, 저장, 모두 저장)의 단축키. 입력 칸에서 키를 눌러 정하고 Delete / Backspace / X 로 지운다. 쓸 수 있는 조합은 Ctrl 또는 Alt + 영문자 / 숫자 / Enter, 또는 F1~F12 이고, 브라우저가 쓰는 조합(Ctrl+N / T / W, F5 등)과 편집기 기본 편집 키(복사, 붙여넣기, 실행 취소, 찾기 등), 명령끼리 겹치는 조합은 저장하지 않는다. 설정 키 `main.sqleditor.shortcut`(VTPREFERENCES, 접속 DB + 사용자 단위)에 JSON 으로 저장한다. `SqlEditorPanel` 은 편집기 명령(`editor.addAction`)을 설정이 바뀔 때마다 지우고 다시 등록해 바로 반영하고, 도구 모음 설명과 상단 메뉴의 단축키 표시도 설정을 따른다. 기본값은 이전과 같다(Ctrl+Enter, Shift+Alt+F, Ctrl+S, Ctrl+Shift+S). 테스트: `tests/workspace/shortcut-settings.test.tsx`.
  - SQL 포맷 설정(`tools/FormatSettingsSection.tsx`, 모델 `tools/formatSettings.ts`, 2026-12-24): 편집기의 SQL 포맷(Shift+Alt+F) 결과 모양. 키워드 대소문자(그대로 / 대문자 / 소문자), 들여쓰기(공백 2 / 4 / 8칸, 탭 문자), 쉼표 위치, AND / OR 위치, 한 줄 최대 길이(0~1000), SQL 문 사이 빈 줄(0~3), 주석 유지. 설정 키 `main.sqlformat.setting`(VTPREFERENCES, 접속 DB + 사용자 단위)에 JSON 으로 저장한다. 편집기는 포맷할 때 이 값을 `/sql/format` 의 파라미터로 함께 보내고(`getFormatSettings`, 한 번 읽으면 다시 읽지 않는다), 서버(`VarsqlFormatOption`)가 검사해 daracl-sql-formatter 옵션으로 쓴다. 값이 없거나 틀리면 포맷터 기본값(설정을 넣기 전 결과)이다. 미리 보기는 예제 SQL 을 서버 포맷터로 포맷한 결과다. 테스트: `tests/workspace/format-settings.test.tsx`, `VarsqlFormatterUtilTest`, `SqlWorkspaceApiTest`.
  - 고급 설정(JSON)은 2026-12-22 사용자 요청으로 뺐다. 화면 설정 / 내보내기 / 여러 DB SQL 실행 값을 JSON 으로 직접 보고 고치는 화면은 없다(각 기능 화면이 저장한다).
  - 테스트: `tests/workspace/context-menu-settings.test.ts`(변환, 확인, 기본 템플릿 전체 실행), `db-preferences-dialog.test.tsx`(트리, 편집, 적용, 오류, 기본값, 고급 설정).

### 3.0.6 사용자 화면 / APP 정보 배치(기존 화면에 맞춤)

- 사용자 메인: 데이터베이스 선택은 상단 바 VarSQL 옆 select(`MainLayout` 의 `HEADER_SLOT_ID` 자리에 portal). 왼쪽 DB 목록 / 좁은 화면의 DB 목록 서랍은 없앴다.
- 객체 패널: 목록을 @daracl/grid(객체명 / 설명)로. 객체명을 누르면 메타 정보와 함께 table / view 는 `select * from 이름` 을 실행해 결과 패널에 보인다(건수는 DB 의 limitSelectRow). 설명을 누르면 메타 정보만. 우클릭은 그리드 `contextMenu.beforeActivate` 로 행을 받아 기존 메뉴를 띄운다(메뉴 맨 위 "SELECT 결과 보기"). 객체 유형은 위쪽 탭(기존 화면과 같음, 마우스 휠로 좌우 이동 `useHorizontalWheel`). 검색은 그리드 자체 search 기능(머리글 왼쪽 검색 아이콘 / Ctrl+F, 맞지 않는 행 숨김). 같은 설정(`GRID_SEARCH`)을 메타 정보, SQL 결과, 컬럼 정보 그리드에도 쓴다.
- SQL 툴바 순서(기존 main.jsp): 실행 · 취소 | 새 파일 · 파일 목록 · 저장 · 모두 저장 | 실행 취소 · 다시 실행 · 자동 줄바꿈 · 미니맵 · 텍스트 변환 | 포맷 · 보내기 … 오른쪽 끝 "파라미터". 아이콘 버튼은 title / aria-label 로 이름을 준다.
- SQL 작업 화면 상단 메뉴: `MenuEntry.children` 로 하위 메뉴(2레벨에 마우스를 올리거나 → 키로 옆에 3레벨, ← / Esc 로 닫음, 오른쪽에 자리가 없으면 왼쪽). 도구 메뉴는 기존 header.jsp 와 같이 가져오기 / 내보내기 ▸ / 보기 ▸ / 유틸 ▸. `divider` 로 구분선.
- SQL 결과 우클릭(기존 initResultDataContentMenu): Copy / 컬럼명 ▸ (컬럼명 복사, 컬럼명 추가, 컬럼명 & 값 추가 — `columnInsertText` 가 기존 addTextChangeFormat 과 같은 문장을 만든다) / 상세 보기(`RowDetailDialog`, 보이는 행 기준 이전 / 다음) / 다운로드 ▸ (전체 또는 선택 데이터 × EXCEL / CSV / XML / JSON). 컬럼 탭 우클릭은 Copy. 결과 셀을 두 번 누르면 값을 편집기 커서 위치에 넣는다(기존 cellDblClick, null 은 넣지 않음). 그리드 `contextMenu.beforeActivate` 로 셀을 받고 화면 메뉴(ContextMenu)를 띄우며, 그리드 자체 빈 메뉴 틀은 `.dg-contextmenu:empty` 로 숨긴다. 하위 메뉴는 화면 기준(fixed)이라 스크롤 영역 메뉴 안에서도 잘리지 않는다.
- 객체 고르기(`TransferList`, 기존 pubMultiselect): 두 @daracl/grid. 왼쪽 행 [추가] / 두 번 누르기, 오른쪽 행 [삭제], 전체 추가 / 전체 삭제, 두 그리드 모두 그리드 검색. `onReorder` 가 있으면 오른쪽에 끌기 손잡이(☰, rowMove enabledDragHandle)로 순서를 바꾸고, `targetColumns` 의 editable 칸은 오른쪽 그리드에서 고친다(`onEdit`, 나갈 때 / 추가·삭제·이동 전에 값을 올림). 쓰는 곳: 테이블 명세서의 테이블(이름 / 설명), 테이블 데이터 내보내기, DDL 변환, 매니저 작업(백업 테이블 / 객체 유형 / 실행 Task 순서), DB 매니저, DB 그룹 DB / 사용자.
- 테이블 명세서 컬럼: 그리드 하나(앞 체크박스 = 넣기 / 빼기, ☰ 로 순서, 이름 / 너비 두 번 눌러 수정). 내려받을 때 그리드의 행 순서와 체크(`getCheckedItemByName('code')`)를 읽어 체크한 것만 code / title / width 로 보낸다. 저장한 설정이 있으면 그 컬럼만 체크(순서 유지), 없으면 전부 체크.
- DDL 내보내기: 객체 유형 탭마다 체크박스 그리드 하나(객체명 / 설명, 그리드 검색). 체크는 유형별로 기억해 탭을 오가도 유지하고, 체크한 것만 목록 순서대로 보낸다.
- 메타 정보 그리드 우클릭(기존 rowOptions.contextMenu): 여러 행 선택(multiRow). 테이블 = Copy / 컬럼명 추가 / sql ▸ select·selectWhere·insert·update / 사용자 템플릿 그룹 ▸, 뷰 = Copy / Select query, 그 밖 = Copy. 고른 컬럼은 선택한 행(목록 순서), 선택 밖을 우클릭하면 그 행만(`pickColumns`, `generateColumnSql`).
- DB 탭(사용자 메인): 열린 탭 / 순서 / 마지막에 보던 탭을 서버에 저장(기존 connTabInfo: `PUT /api/databases/{conuid}/tab` mode add·view·del·moveTab)하고, 다시 로그인하거나 새로 고치면 `GET /api/user/connection-tabs` 로 그대로 연다. 탭은 끌어서 순서를 바꾼다. 탭의 ↻ 는 그 DB 작업 화면만 새로 만든다(기존 iframe 다시 읽기와 같은 효과: DB 탭마다 store / 레이아웃 / 편집기 모델이 따로라 React key 만 바꾸면 된다). 저장 안 한 SQL 탭이 있으면 저장 후 / 저장 없이 / 취소를 묻는다(`workspaceHandles`). F5 / Ctrl+F5 / Ctrl+R 도 보고 있는 DB 만 다시 부른다(기존 VARSQL.unload('top') → pageRefresh, iframe 불필요). 열린 DB 가 없으면 브라우저 새로 고침. 다시 부르기 전에 실행 중인 SQL 은 취소한다.
- 로딩 / 오류 / 빈 상태: 공통 `StatusView`(LoadingView: 영역 가운데 스피너 + 문구, ErrorView: 다시 시도, EmptyView). DB 작업 화면, 사용자 메인, 라우터 대기, 지연 편집기, 설정 화면 등에 쓴다.
- LIMIT: 파일 탭 왼쪽 선택(기존 main.jsp). 100 / 500 / 1000 / 5000 / 10000 중 DB 최대 조회 건수보다 작은 것 + 최대 건수, 기본 100. store `limit` / `setLimit`(최대 건수를 넘지 않음).
- SQL 실행 중: 편집기 영역 위에 로딩(경과 초 + 취소 버튼, `ExecutingOverlay`). 실행 요청의 식별자는 `requid$`(서버 `SqlStatementInfo.requid$`)로 보내야 취소가 실행 중인 문장을 찾는다.
- SQL 파라미터: 편집기 오른쪽에 Key | Value(최대 2000자) | + 머리글, 한 줄에 키와 값(값 칸은 세로로 늘릴 수 있음).
- APP 정보(관리자 > 환경정보): 그리드 대신 표(`KeyValueTable`). db / mail 같은 객체 값은 칸 안에 하위 표로 펼친다. 비밀번호는 서버 bean 의 `@JsonIgnore` 로 내려오지 않는다.

### 3.0.7 처음 로드 / 도구 그리드 (2026-12-20)

- 사용자 메인: 저장된 DB 탭은 목록만 그리고, 작업 화면은 보고 있던 탭만 만든다. 다른 탭은 처음 누를 때 만들고, 한 번 만든 탭은 숨겨도 유지한다. 닫았다 다시 열면 새로 만든다(`tests/user/user-main-tabs.test.tsx`).
- 작업 화면 패널(객체, 메타 정보, SQL, 결과, 용어집, 이력, 게시판)은 @daracl/layout 의 `lazy: true` 로 처음 보일 때 만든다(같은 스택의 다른 탭은 누를 때).
- 테이블 생성 SQL 만들기: 컬럼 표를 DaraGrid 로 바꿨다(PK 체크박스, 길이 number, NULL Y/N dropdown, 두 번 눌러 고치기, ☰ 로 순서 바꾸기, 빼기 버튼). 행은 `getAllItems()` → `toGenColumns` 로 읽는다.
- 테이블 컬럼 찾기: 결과를 DaraGrid(번호, 그리드 검색)로 바꿨다.
- 여러 DB 에 SQL 실행: 이전처럼 SQL 편집기(Monaco)와 DB 별 결과 그리드(결과 패널과 같은 `toGridFields`)로 바꿨다. DB 목록에 전체 선택을 넣었다.

### 3.0.8 다국어 (2026-12-21)

- 기존과 같이 ko / en / ja / zh 를 지원한다. 원문(한국어)이 키: `t('저장')`, 값 자리는 `t('{0}건', count)`. 문장 안에 코드 / 굵은 글씨가 들어가면 `tn('{0} 을 누르세요', <b>…</b>)`(`common/i18n/rich.tsx`)로 문장을 나누지 않는다.
- 사전: `src/common/i18n/locales/{en,ja,zh}.json`(한국어는 사전 없음). 고른 언어의 사전만 시작할 때 불러온다(main.tsx 가 `loadLanguage()` 뒤에 App 을 불러온다).
- 언어 정하기: 로그인 사용자 언어(프로필 lang, `LoginUser.locale`) → localStorage `varsql.lang` → 브라우저 언어 → en(기존 LocaleConstants 기본값). 로그인 화면에 언어 선택을 두고, 로그인 / 환경설정 > 일반에서 언어를 바꾸면 저장 후 다시 읽는다(기존과 같음).
- API 요청에는 `Accept-Language` 를 붙인다. @daracl/grid 문구(`setGridMessage`), HugeRTE(ko 만), cron builder(ko / en) 도 언어를 따른다.
- 저장된 작업 화면 레이아웃의 패널 이름은 불러올 때 지금 언어 이름으로 바꾼다(`PANEL_TITLES`).
- 문구를 새로 쓰면 en / ja / zh 사전에도 넣어야 한다. `tests/common/i18n.test.ts` 가 소스의 모든 `t()` / `tn()` 원문이 사전에 있는지, 세 사전의 키와 `{n}` 자리가 같은지 확인한다(원문은 글자 그대로만 쓴다).
- 서버 메시지도 요청 언어로 온다(아래 08 문서 "서버 메시지 다국어"). 토스트는 줄바꿈(\n)을 그대로 보여 준다.
- 알려진 한계: DB / JDBC 드라이버가 만든 오류 문구와 SQL 파서의 상세 내용은 원문 그대로다. HugeRTE 는 en / ja / zh 에서 영어로 나온다.

### 3.0.9 SQL 작업 화면 상단 메뉴 (2026-12-21)

- 기존 `database/_templates/header.jsp` 와 같은 구성: 파일 / 편집 / 검색 / 도구 / 도움말, 오른쪽에 게시판 / 게시판 새로 고침.
  - 파일: 새 파일, SQL 파일 목록, 저장, 모두 저장 | 가져오기... | 새창보기 | 닫기(이 DB 탭을 닫는다. 저장하지 않은 SQL 이 있으면 묻는다)
  - 편집: 실행 취소, 다시 실행 | SQL 실행, SQL 포맷 / 검색: 찾기, 바꾸기
  - 도구: 내보내기 ▸ (테이블 명세서 / DDL / 데이터) | 컴포넌트보기 ▸ (용어집 / History / 게시판) | 테마설정 ▸ (light / dark), Text Diff | 레이아웃 초기화 | 유틸리티 ▸ (테이블 생성 / 멀티 DB SQL 실행 / 테이블 DDL 변환 / 테이블 컬럼 조회) | 설정
  - 도움말: DB 정보, VARSQL 정보(버전은 `backend/gradle/libs.versions.toml` 의 varsql, vite `__APP_VERSION__`)
- 1단계 메뉴는 아래 화살표 없이 그린다(`MenuButton caret={false}`). 결과 패널의 내려받기 같은 다른 메뉴 버튼은 그대로 화살표가 있다.
- Text Diff: 두 쪽을 고칠 수 있는 비교 편집기(`DiffViewer editable`), 이전 / 다음 차이로 이동. `DiffViewer` 는 닫을 때 Monaco 모델을 편집기가 지워진 뒤에 지운다(DB 비교 화면의 같은 콘솔 오류도 사라진다).
- 테마설정은 상단 바의 테마 전환과 같은 설정(`requestTheme` → MainLayout)이다.
- 게시판 새창보기(기존 boardList.jsp / boardDetail.jsp 의 새창보기 링크): 게시판 패널의 목록 / 글 읽기에 [새창보기]. 새 창은 `/app/database/board?conuid=…[&articleId=…]`(`pages/database/board`, 같은 `BoardPanel`, 글 번호가 있으면 그 글을 먼저 연다). 매니저 게시판 관리에는 버튼이 없다(`onNewWindow` 를 넘길 때만).

### 3.0.10 객체 패널 스키마 선택 (2026-12-21)

- 기존 `dbObjectComponentTemplate` 의 db-schema 와 같이 객체 패널 맨 위에 [기본 스키마 보기] 버튼 + 스키마 선택. 스키마가 하나면 고를 수 없게(비활성) 이름만 보인다. 기본 스키마에는 "(기본)" 을 붙인다.
- 상태: `WorkspaceState.schema` / `setSchema`(바꾸면 고른 객체를 비운다). 처음 값은 화면 설정 `main.database.setting` 의 `selectSchema`(목록에 있을 때) → 접속 기본 스키마(기존 initSchema). 바꾸면 같은 설정에 저장한다(`createLayoutStorage().update`, 레이아웃 값과 서로 덮어쓰지 않는다).
- 요청: 객체 목록 / 메타 정보 / DDL / 데이터 내보내기 / SQL 실행에 schema 를 넣는다(기존 `_getParam`).
- SQL 에 쓰는 이름: 기본 스키마가 아닌 스키마를 보고 있으면 `스키마.이름`(기존 `getTableName`). 이름 누름 SELECT, SQL 만들기, 컬럼 SQL, 사용자 템플릿의 `table.name`.
- 백엔드 수정: REST 경로의 `{conuid}` 가 요청 파라미터 schema 다음에 바인딩되어 `DatabaseParamInfo.setDatabaseInfo` 가 고른 스키마를 기본 스키마로 덮어쓰던 문제(기존 화면은 conuid 가 파라미터라 순서가 달랐다). 이제 순서와 상관없이 요청한 스키마를 쓰고, 비어 있으면 기본 스키마.

### 3.0.11 여러 DB 에 SQL 실행 화면 (2026-12-21)

- @daracl/layout 기반(`tools/MultiDbSqlDialog.tsx`, 기존 multiDbSqlExecute.jsp 의 Golden Layout 구성과 같다).
  - 위 SQL 패널(`mdbSql`, 닫기 없음): 실행 버튼(Ctrl+Enter) / LIMIT / 레이아웃 초기화 + 왼쪽 DB 목록 + 편집기.
  - 아래 DB 별 결과 패널(`mdbResult`, id `mdbResult-{conuid}`, 탭 이름 = DB 이름)을 가로로. 지금 DB 결과 패널은 닫을 수 없다.
  - DB 를 체크하면 마지막 결과 패널 오른쪽에 패널을 넣고, 체크를 풀거나 패널을 닫으면 빠진다(고른 DB = 레이아웃의 결과 패널).
  - 크기 / 위치 / 탭 겹치기 / 최대화는 레이아웃 기능. 결과 그리드는 패널 크기를 따른다.
- 저장: 기존 설정 키 `multiple.database.sqlexecute` 의 `layout`(다른 값 sql / conuids 는 그대로). 기존 Golden Layout 저장값은 컴포넌트가 달라 쓰지 않고 기본 레이아웃으로 연다. 저장된 레이아웃에 없어진 DB 패널은 뺀다.

- 결과 패널 크기: DB 를 체크하거나 풀 때, 결과 패널 탭을 닫을 때 결과 패널이 나란히 있는 분할(row)의 크기를 같게 다시 나눈다(`equalizeResults`). 마지막 패널 자리만 반씩 나눠 점점 작아지던 문제 수정.

### 3.0.12 객체 우클릭 메뉴 (2026-12-21)

- 기존 varsql.db.ui.js 컨텍스트 메뉴와 같은 구성(`ObjectPanel.menuItems`).
  - 테이블: 객체 이름(제목) / 데이터 보기 ▸ 데이터·건수(실행) / 복사(객체 이름) / sql ▸ select * · select column · select count · insert · update · delete · drop(편집기에 넣기) / 사용자 템플릿 그룹 ▸ / 내보내기 ▸ 데이터 내보내기 / 새로고침.
  - 뷰: 데이터 보기 ▸ / 복사 / sql ▸ select * · select column / 사용자 템플릿 ▸ / 새로고침.
  - 그 밖의 객체(프로시저, 함수, 인덱스, 트리거, 시퀀스): 이름 / 복사 / 새로고침.
  - 편집기가 없으면 sql ▸ 은 비활성(기존 disableItemKey). DDL 보기는 새 화면에서 더한 항목이라 남겼다.
- 객체 / 메타 정보 그리드 selectionMode = multiCell(끌기 / Shift / Ctrl 로 셀 영역 선택, Ctrl+C 복사). 메타 정보 메뉴의 컬럼은 선택 영역의 행. 단 getSelectedRowIds() 는 최소~최대 행을 모두 주므로(Ctrl 로 1, 3 행을 고르면 1~3 행) 셀이 실제로 선택된 행만 고르는 `selectedRowIds`(common/components/grid/gridSelection.ts, 그리드 내부 isSelection 사용)를 쓴다.

### 3.0.13 ERD 보기 (2026-12-21)

- 도구 > 유틸리티 > ERD 보기(`tools/ErdDialog.tsx`). 스키마를 고르면 그 스키마의 테이블(컬럼 포함)과 FK 관계를 그린다.
  - 테이블: 기존 `/objects?objectType=table&schema=`(컬럼 검색과 같은 API). 관계: `/utils/erd/relations?schema=`. 스키마 목록: `/utils/erd`.
  - 휠 확대 / 축소, 배경 끌어 이동, 테이블 끌어 옮기기, 테이블 누르면 관계 강조, 머리글 세모로 접기, 화면 맞춤 / 자동 배치 버튼.
  - 테이블 찾기(이름 일부, 가운데로 이동), 모두 접기 / 펴기, "이름으로 관계 추정"(FK 가 없는 DB 용: 다른 테이블의 단일 PK 와 이름이 같은 컬럼).
  - 테마(밝게 / 어둡게)는 화면 테마를 따른다.
- 그림은 `@daracl/diagram`(`frontend/vendor/daracl-diagram-0.2.0.tgz`, 원본 `F:\09.opensource\daracl\ui-diagram`). D3 기반, 프레임워크 독립(d3 를 번들에 포함해 런타임 의존성 없음). 화면을 처음 열 때 동적 import 로 불러온다.
  - 코어(Diagram: 확대·축소, 끌기, 연결선 경로, 자동 배치) + 모듈(ERD). flowchart 등은 같은 코어에 렌더러 모듈로 붙인다(ui-diagram README).
- 테이블 위치는 저장하지 않는다(열 때마다 자동 배치).

### 3.0.14 ERD 새창보기 / 이미지 다운로드, 객체 더블클릭, 메타 정보 탭 (2026-12-21)

- ERD 화면을 `ErdView`(대화상자와 새 창이 같이 쓴다)로 나눴다.
  - 새창보기: `/database/erd?conuid=&schema=`(`pages/database/erd`, 게시판 새창보기와 같은 방식). 지금 보는 스키마로 연다. 새 창에는 새창보기 버튼이 없다.
  - 이미지 다운로드: PNG(`erd-{스키마}.png`, 2 배 해상도) / SVG. 화면 배율 / 이동과 상관없이 전체 그림, 화면 테마의 색 그대로. 라이브러리의 `download()`(`toSVG` / `toImageBlob`)를 쓴다(@daracl/diagram 0.2.0).
  - vendor tgz 를 같은 버전으로 바꾸면 Vite 개발 서버가 예전 번들(node_modules/.vite)을 계속 쓴다. 내용이 바뀌면 버전을 올린다.
- 객체 목록: 객체명을 한 번 누르면 선택(메타 정보)만, 더블클릭하면 테이블 / 뷰의 데이터를 조회한다(`onCellDblClick`).
- 메타 정보: Column / DDL 탭(기존 dbObjectMetadata). DDL 은 탭을 볼 때 `/objects/ddl` 로 읽고, 객체를 바꿔도 보던 탭을 유지한다. 객체 이름 줄은 두지 않는다.

### 3.0.14.1 ERD 수정 / 저장 / 이력 비교 (2026-12-22)

- `@daracl/diagram` 0.2.3(npm 레지스트리 패키지. 2026-12-23 부터 `vendor/` tgz 대신 npm 을 참조한다): 찾기(도구 모음 입력란, Ctrl+F — 화면의 테이블 찾기는 없앴다), 편집(테이블 / 컬럼 / 관계선), 크기 바꾸기, 실행 취소, `toJSON` / `loadJSON`.
- 테이블(`varsql_6.xml`): `VTERD`(VCONNID PK, ERD_VAL, VERSION, REG_ID, REG_DT, UPD_ID, UPD_DT), `VTERD_HISTORY`(HIST_SEQ PK, 나머지 같음).
  - VTERD 는 접속 db 하나에 한 줄이다. 스키마별 ERD 는 `ERD_VAL` 한 값에 묶는다: `{ "format": 1, "schemas": { "<스키마>": <diagram toJSON> } }` (`tools/erd/erdModel.ts`).
  - 저장할 때마다 VERSION 이 1 오르고, 바뀌기 전의 VTERD 한 줄이 그대로 VTERD_HISTORY 로 간다. 읽어 간 버전과 다르면 409 — 화면은 물어본 뒤 최신 값 위에 지금 스키마만 넣어 다시 저장한다.
- 화면(`tools/ErdDialog.tsx` 의 `ErdView`, 대화상자와 새 창 공통):
  - 저장한 ERD 가 있는 스키마는 그것을, 없으면 DB 메타 정보를 그린다. 상태 줄에 테이블 / 관계 수, 저장 버전 · 수정자 · 시각, "수정됨(저장 안 함)".
  - 수정 모드(체크) → 라이브러리 편집 도구. 저장, DB 에서 다시 불러오기(위치는 그대로, DB 내용으로), 이력 비교. 저장하지 않고 스키마 변경 / 닫기 / 창 닫기를 하면 묻는다.
  - "이름으로 관계 추정"은 DB 에서 읽은 그림에만 쓴다. 스키마 목록을 주지 않는 DB(H2)도 지금 스키마가 선택 상자에 보인다.
  - 테이블 이동은 라이브러리가 `change` 로 알리지 않아 `nodeMoveEnd` 에서 위치를 비교해 수정 여부를 정한다(클릭만으로는 수정으로 보지 않는다).
- 이력 비교(`tools/erd/ErdHistoryDialog.tsx`): 왼쪽 버전 목록 → 고른 버전의 그림(보기 전용) + "고른 버전 → 비교 대상" 차이(테이블 / 컬럼 / 관계의 추가 · 삭제 · 변경, 배치 차이 수).
  - 비교 대상: 지금 화면 / 저장된 최신 버전 / 다른 이력 버전. 비교 대상에 없는 테이블은 빨강, 바뀐 테이블은 노랑 머리글.
  - "이 버전을 화면에 불러오기": 그 버전을 편집 화면에 올린다(저장을 눌러야 반영).
- 테스트: `tests/workspace/erd-dialog.test.tsx`, `erd-model.test.ts`, 연동 `tests/integration/11-erd.it.ts`, 백엔드 `SqlWorkspaceApiTest.erdSaveKeepsHistory`.

### 3.0.15 결과 다운로드 메뉴, SQL 파일 목록, 용어집 그리드 (2026-12-21)

- 결과 그리드 우클릭 > 다운로드 > [선택 데이터 체크박스] / EXCEL / CSV / XML / JSON (기존 메뉴와 같다). 체크하면 선택한 영역만, 아니면 전체를 내려받는다. 메뉴는 그리드 자체 메뉴(`@daracl/grid` 1.0.1 의 contextMenu checkbox, `resultMenuItems`)를 쓰고, 선택 영역이 없으면 컬럼명 / 행 밖이면 상세 보기를 `disableItem` 으로 막는다. 결과 탭 오른쪽 위 내려받기 버튼은 없앴다.
  - 기존은 다운로드 하위 메뉴의 "선택 데이터" 체크박스였다. 메뉴 컴포넌트에 체크박스 항목이 없어 전체 / 선택을 한 단계로 나눴다.
  - 전체 EXCEL / CSV / JSON 은 그리드 자체 내보내기(`exportExcel` / `exportCsv` / `exportJson`, 브라우저에서 만든다).
  - XML 과 선택 내려받기는 서버(`/sql/grid-download`). 그리드에 XML 이 없고, `selectedOnly` 는 행만 걸러 선택한 컬럼만 내보내지 못하며 Excel 에는 선택 옵션이 없다.
  - 결과 그리드도 `selectionMode: 'multiCell'`(셀 범위 선택). 선택 내려받기 / 컬럼명 메뉴가 이 영역을 쓴다.
- 패널 끝의 세로 줄(`components/SideBar.tsx`, 너비 40px): 버튼을 누르면 줄 옆에 그 항목의 패널이 펴지고, 다시 누르면 접힌다. 한 번에 하나만 편다. `side` 로 왼쪽(기본) / 오른쪽을 고른다.
  - 항목은 그 패널의 `sideItems`(`{ id, label, title, icon, render }`). 새 기능은 여기에 한 줄을 더하면 버튼 / 패널 / 기억이 따라온다. 편집기(왼쪽): `SqlEditorPanel`, 결과(오른쪽): `SqlResultPanel`.
  - 펴 둔 항목은 브라우저(localStorage `varsql.editorSide.active` / `varsql.resultSide.active`)에 기억한다. 기존은 서버 화면 설정(sqlFileConfig)에 저장했다.
  - 이력(결과 패널 오른쪽 끝): 조회(SELECT) 결과를 최근 것부터 10건(`MAX_SELECT_HISTORY`)까지 둔다(store `selectHistory`). 누르면 SQL 을 다시 실행하지 않고 그때의 결과를 보여 준다. 보고 있던 탭(결과 / 컬럼)을 유지하고, 로그 탭에서만 결과 탭으로 넘어간다.
    - 변경 문장과 실패한 실행은 넣지 않는다. 여러 문장이면 조회 결과마다 한 건(몇 번째 문장인지 표시). 작업 공간(DB 탭)마다 따로이고 화면을 닫거나 새로 고치면 없어진다(서버에 저장하지 않는다).
  - File: SQL 파일 목록(`components/SqlFileListPane.tsx`, 기존 varsql-file-save-list). 입력하는 대로 이름으로 거르고, 누르면 열며, 이름 바꾸기 / 삭제는 줄에 마우스를 올리면 나온다. 파일 > SQL 파일 목록 메뉴도 이 패널을 편다.
- 용어집: 공통 목록 그리드(`ListGrid`)로 바꿨다. 검색은 그리드 toolbar, 쪽 번호는 그리드 footer(서버 페이지). 더블클릭하면 약어(없으면 영문 / 용어)를 편집기에 넣는다.
- 객체 패널: 우클릭 메뉴의 DDL 보기는 뺐다(DDL 은 메타 정보의 DDL 탭에서 본다). 스키마가 하나뿐이면 선택 상자 대신 읽기 전용 입력으로 보인다.
- 어두운 테마: @daracl/layout 은 기본이 밝은 색이라 `assets/styles/index.css` 의 `.dark .daracl-layout` 에서 레이아웃 색 변수(--vl-*)를 앱 색(--background, --card, --border …)에 연결한다. 레이아웃을 쓰는 화면(SQL 작업 화면, 여러 DB SQL 실행 등)에 모두 적용된다.
- 테마는 두 가지다(상단 바와 본문이 따로).
  - 사용자 테마: 사용자 메뉴(이름 클릭)의 밝은 / 어두운 테마. localStorage `varsql.theme`. 상단 바는 늘 이 테마다(`MainLayout` 이 상단 바를 `.dark` / `.light` 로 감싼다). SQL 작업 화면이 아닌 화면은 본문도 이 테마.
  - DB 테마(기존 screenSetting.mainTheme): 도구 > 테마설정. DB 마다 따로 가지고 DB 별 화면 설정(main.database.setting 의 `mainTheme`)에 저장한다. 저장한 값이 없으면 사용자 테마에서 시작한다.
  - 보고 있는 DB 탭(`DatabaseWorkspace` 의 `active`)이 `requestTheme(theme)` 로 본문 테마(html.dark)를 정한다. 탭을 바꾸면 그 탭의 테마로 바뀌고, SQL 작업 화면을 떠나면 `requestTheme(null)` 로 사용자 테마로 돌아간다. 대화상자 / 메뉴(body 에 그리는 것)는 본문 테마를 따른다(상단 바에서 연 사용자 메뉴 / 쪽지 포함).
  - CSS: `.light` 는 `:root` 와 같은 밝은 토큰을 다시 정하고, `dark:` 변형은 `.light` 안에서 꺼진다. `useDarkMode()` 는 본문 테마를 `useSyncExternalStore` 로 읽는다(편집기 / ERD / 뷰어).
- DB 탭 단위 오류 경계(`common/components/ErrorBoundary.tsx`): 한 DB 화면의 렌더링 오류는 그 탭에서 멈추고 오류 화면(다시 시도)을 보인다. 다른 DB 탭과 상단 메뉴는 그대로 동작한다. 이벤트 처리기 / 비동기 오류는 원래 화면을 내리지 않는다. 무한 루프처럼 브라우저 스레드를 붙잡는 문제는 막지 못한다(같은 출처 iframe 도 같다).
- AI 설정(새 기능, 관리자 메뉴 > AI 설정): AI Provider(`pages/admin/pages/AiProvidersPage.tsx`), AI 모델(`AiModelsPage.tsx`), API 는 `pages/admin/aiApis.ts`. 테이블은 `VTAI_PROVIDER` / `VTAI_MODEL`(`changeset/h2/varsql_4.xml`, 시작할 때 자동 적용).
  - Provider: 코드(영문 / 숫자 / - / _, 중복 불가), 이름, API Base URL, API 버전, API Key, 정렬순서, 사용 여부, 설명. API Key 는 DB 비밀번호와 같은 방식으로 암호화해 저장하고 화면에는 저장 여부만 보여 준다. 수정은 "API Key 변경" 을 체크했을 때만 바꾼다(비우면 삭제). 모델이 남은 Provider 는 지울 수 없다.
  - 모델: Provider(수정 때는 바꿀 수 없음), 모델 코드(공백 불가, 같은 Provider 안에서 중복 불가), 이름, 사용 여부, 기본 모델(Provider 마다 하나, 사용 안 함 불가), SQL 생성에 사용, 구조화 출력 지원, 최대 출력 토큰, 요청 제한 시간, 모델 옵션(JSON 객체), 설명.
  - 지금은 설정을 저장만 한다. 이 설정으로 AI 를 부르는 기능(SQL 생성 등)은 아직 없다.
- 실행계획(새 기능): SQL 도구 모음의 실행계획 버튼 / 편집기 우클릭 메뉴를 눌렀을 때만 구한다(단축키 없음. SQL 실행이나 탭 이동으로는 구하지 않는다) → 결과 패널의 실행계획 탭(`panels/SqlPlanView.tsx`). 선택 영역(없으면 전체)의 문장마다 계획을 구한다.
  - 백엔드: DB 마다 얻는 방법이 달라 `com.varsql.core.sql.plan.ExecutionPlan` 구현을 `com.varsql.db.ext.{db}` 에 두고 `@MetaBeanConfig(executionPlanBean = …)` 로 등록한다. 구현이 없는 DB 는 지원하지 않음(버튼 / 탭을 숨긴다).
    - H2: `EXPLAIN [ANALYZE]` (글, 접근 경로 주석을 단계로) / MySQL: `EXPLAIN` 표, `EXPLAIN ANALYZE` 글 / MariaDB: `EXPLAIN`, `ANALYZE` 표 / PostgreSQL: `EXPLAIN (FORMAT JSON[, ANALYZE])` 트리
    - Oracle · Tibero: `EXPLAIN PLAN SET STATEMENT_ID … FOR` + PLAN_TABLE 트리(+ DBMS_XPLAN 글) / SQL Server: `SET SHOWPLAN_ALL ON` 표 → 트리 / Sybase: `SET SHOWPLAN ON` + `SET NOEXEC ON` 메시지 / CUBRID: 드라이버 `getQueryplan`
    - 실제 실행 계획(analyze)은 H2 · MySQL · MariaDB · PostgreSQL 의 조회 문장만. 계획을 구한 뒤에는 항상 rollback 하고, 세션 설정(SHOWPLAN 등)은 되돌린다. H2 만 실제 DB 로 확인했고 나머지는 변환 로직만 테스트했다.
  - 화면: 트리(작업 / 객체 / 비용 / 예상 행 / 실제 행 / 시간 / 상세, 값이 없는 열은 숨김) · 표 · 원문 중 DB 가 준 것만 고를 수 있다. 테이블 전체 읽기 단계와 자기 비용(누적 비용 − 자식 비용)이 가장 큰 단계를 표시한다. 계획은 결과와 같이 SQL 파일 탭마다 따로 둔다(`ResultView.plans / planError / planRequest`). 구하는 중에 탭을 옮겨도 구한 탭에 남고, 탭을 닫으면 버린다.
  - 다른 작업 보호: 문장마다 시간 제한 30초(`AbstractExecutionPlan.TIMEOUT_SECONDS`), 계획 줄 5,000 / 글 50만 자 / 문장 20개 제한, DB 접속마다 동시에 2건(`SQLServiceImpl.EXPLAIN_CONCURRENCY`, 넘으면 기다리지 않고 busy 오류), SQL 실행 로그 · 이력 · 통계는 남기지 않는다. SHOWPLAN / NOEXEC 를 되돌리지 못하면 그 물리 커넥션을 닫아 풀이 다시 쓰지 못하게 한다. 화면은 SQL 실행과 따로 움직이고(실행 중에도 계획, 계획 중에도 실행), 1,000줄까지만 그리며, 계획 탭을 `ErrorBoundary` 로 감쌌다.
- SQL 편집기 자동완성(기존 addSuggestionInfo / sql-hint, `workspace/sqlCompletion.ts`): 입력 중 또는 Ctrl+Space 로 뜬다.
  - 키워드 / 함수, 보고 있는 스키마의 테이블 / 뷰, SQL 문(; 단위)에 쓴 테이블의 컬럼과 별칭.
  - `테이블.` / `별칭.` / `스키마.테이블.` 뒤에는 그 컬럼만, `스키마.` 뒤에는 그 스키마의 테이블 / 뷰.
  - 커서 자리에 올 것은 `@daracl/sql-parser`(`F:\09.opensource\daracl\ui-sql-parser`, `frontend/vendor/daracl-sql-parser-*.tgz`)의 `complete(sql, offset, { dialect })` 가 SQL 문법으로 알아낸다. 방언은 DB 종류(`info.type`)로 고른다(H2, MySQL, MariaDB, Oracle, SQL Server, PostgreSQL, CUBRID, Tibero. 모르는 DB 는 standard). `sqlCompletion.ts` 는 그 결과(`names` 이름 종류 / 한정자, `tables` 쓸 수 있는 테이블 · 별칭 · CTE · 서브쿼리, `keywords`)에 이 DB 의 테이블 / 뷰 / 컬럼을 채운다: from / join / update / insert into / delete from 뒤 → 테이블, select / where / on / set / group by / order by 뒤와 `insert into T (` 안 → 컬럼, `values (` 안과 `set 컬럼 =` 뒤 → 값, 그 밖에는 다음 절 키워드. 서브쿼리는 안쪽 테이블이 먼저이고 닫힌 서브쿼리의 테이블은 빠진다. CTE / FROM 서브쿼리는 내보내는 컬럼을 보여 준다. 자리에 안 맞는 후보는 주지 않는다.
  - 새 DB 방언은 라이브러리의 `registerDialect({ id, extends, features, … })` 로 더한다(라이브러리 README). 라이브러리를 고치면 버전을 올려 tgz 를 바꾸고 Vite 를 다시 띄운다(같은 버전이면 사전 번들이 남는다).
  - 객체 목록은 DB 탭 / 스키마마다 한 번 읽어 둔다(객체 패널 새로 고침 때 버린다). 컬럼이 목록에 없으면 필요할 때 읽는다.
  - Monaco 는 `features/suggest/register` 만으로는 목록이 뜨지 않는다(인라인 제안만 등록). `SqlEditor/monaco.ts` 에서 `suggestController` 를 직접 가져온다.
- SQL 편집기 우클릭 메뉴(기존 codeEditor 메뉴): 실행(Ctrl+Enter) / 포맷(Shift+Alt+F) / Diff 를 맨 위에 둔다(`editor.addAction`). Diff 는 고른 글(없으면 전체)을 Text Diff 왼쪽에 넣어 연다. 잘라내기 / 복사 / 붙여넣기는 편집기 기본 항목(영문)이다.

### 3.0.16 AI SQL 도우미 (2026-12-21)

- 위치: `pages/database/workspace/ai/`. SQL 편집기 도구 모음의 "AI" 버튼으로 편집기 오른쪽에 패널을 편다(펴 둔 상태는 `varsql.aiSql.open` 에 기억).
  - `aiSql.ts`: 타입, API(`/databases/{conuid}/ai/…`), 화면 로직(요청 만들기, 선택 영역 교체 조건, 이력 변환 등 순수 함수).
  - `aiChatStore.ts`: 접속 DB 마다 하나인 zustand 저장소. 패널을 닫아도 대화 / 입력 중인 질문이 남는다. 고른 모델은 `varsql.aiSql.model` 에 기억.
  - `AiSqlChatPanel.tsx`: 패널, 답 카드, 비교 대화상자.
- 요청 대상: "새 SQL"(generate) / "현재 SQL 수정"(refine). 편집기에 선택 영역이 있으면 선택 영역만 고친다. 답의 "이 SQL 수정"을 누르면 다음 질문이 그 답을 고친다. 고칠 SQL 이 없으면 항상 새 SQL 이다.
- 오류 수정: 가장 최근 실행이 오류면 입력란 위에 오류와 "AI 로 오류 수정" 버튼이 나온다(fix).
- 답은 자동으로 편집기에 넣거나 실행하지 않는다. 답 카드의 버튼으로만 적용한다.
  - SQL 바꾸기: 편집기 전체를 바꾼다. 요청한 뒤 편집기가 바뀌었거나 되살린 이력의 답이면 비교 화면에서 확인한 뒤 바꾼다.
  - 커서에 넣기: 커서 위치(선택 영역이 있으면 선택 영역)에 넣는다.
  - 선택 영역 바꾸기: 요청할 때 선택했던 위치의 내용이 그대로일 때만 바꾼다. 바뀌었으면 비교 화면을 연다.
  - 비교: 편집기 SQL 과 답의 SQL 을 나란히 보고 바꾼다. 복사.
  - 적용은 편집기 되돌리기(Ctrl+Z) 기록에 남는다. 답의 파라미터 가운데 없는 이름은 파라미터 패널에 줄을 더한다.
- 취소는 화면에서만 응답을 버린다. 서버는 처리를 마치고 이력에 남긴다.
- 쓸 수 있는 모델이 없으면 안내만 보이고 입력할 수 없다. 모델과 API Key 는 관리자 > AI 설정에서 넣는다.

### 3.0.17 로그인 추가 인증(OTP) (2026-12-28)

- 설치 화면(`pages/setup`)의 "로그인 보안" 단계에서 OTP 사용 여부를 고른다(기본 사용 안 함, `appInfo.useOtp`). 사용으로 고르면 관리자도 첫 로그인에서 인증 앱을 등록한다.
- 로그인 화면(`pages/login`): 비밀번호 확인 뒤 서버가 추가 인증을 요구하면 `OtpStep` 을 보인다. 인증 앱 · 이메일 코드 · 복구 코드를 탭으로 고르고(쓸 수 있는 것만), 인증 앱이 없으면 QR 코드(`OtpQrCode`, `qrcode-generator` 2.0.4 로 칸 정보를 받아 svg 로 그린다)와 설정 키로 등록한다. 등록을 마치면 복구 코드 10개를 한 번 보여 준 뒤 다음 화면으로 간다. 잠김 · 수단 없음은 안내만 한다. "처음으로" 는 비밀번호를 비우고 돌아간다.
- `login()` 은 로그인 사용자 또는 추가 인증 상태(`OtpNext`)를 돌려준다(`isOtpNext` 로 구분). 회원가입 뒤 자동 로그인에서 추가 인증이 필요하면 로그인 화면으로 보낸다.
- 데이터 수정의 머리글 help(2026-12-28): SQL 결과 표와 같이 데이터 컬럼 머리글에 help(▲)가 있다. 마우스를 올리면 컬럼 이름과 타입을 보여 주고, 누르면 컬럼 이름을 툴바의 WHERE 조건 끝에 넣고 입력칸으로 간다(`appendWhereColumn`, 조회는 Enter / 돋보기로). `header.help.enabled` 는 끄고 `headerHelp` 를 적은 열에만 나오게 해 수정 / 삭제 아이콘 열에는 없다
- SQL 편집기의 자동완성 창(2026-12-28): 편집기 안이 아니라 body 아래 전용 영역(`common/components/SqlEditor/overflowNode.ts`, `overflowWidgetsDomNode`)에 띄운다 — 패널 경계선 · 옆 패널 제목 줄 · 상단 헤더에 가려지지 않는다
- 데이터 수정의 이어 읽기(2026-12-28): 한 번에 작업 화면의 LIMIT 만큼 읽고, 표를 끝까지 내리면(세로 스크롤 막대가 끝에 닿으면) 다음 행을 같은 조건으로 읽어 뒤에 붙인다(`/sql/execute` 의 `offset`). 표 아래에 읽은 행 수와 "다음 N행 읽기" 가 있다(행이 화면보다 적어 스크롤이 없을 때). 붙이는 행은 `grid.addItems`(조회 행 상태)로 넣어 고친 칸 · 삭제 표시 · 추가한 행이 그대로 남고, 추가한 행이 있으면 그 앞에 들어간다. 이미 읽은 행이 다시 오면 뺀다(`appendEditRows`). 선택은 `selectionMode: 'multiCell'`
- 데이터 수정(`TableDataEditDialog`)의 삭제 표시를 그리드 기능으로 바꿨다(@daracl/grid 1.0.7, 2026-12-28): `deleteMode: 'soft'` + `softDeleteNewRows: false`, 휴지통은 `getItemStatus` 가 `D` 면 `restoreItems`, 아니면 `removeItems`. 삭제 칸만 `enabledOnDeleted` 로 삭제 표시 행에서도 눌린다. 삭제 표시 행의 편집 차단과 모양(`--dg-row-delete-*`, index.css)은 그리드가 맡고, 직접 두던 표시 값(`vsqlDeleted`)과 칸 클래스(`varsql-row-deleted`)는 없앴다. 저장할 행은 전처럼 조회한 값과 비교해 구하고(`diffGridItems`) 삭제 표시만 그리드 상태에서 읽는다
- 매니저 > 사용자 관리: 목록 위 "등록" 버튼(`UserCreateDialog`) — 아이디 · 이름 · 이메일 · 비밀번호(확인) · 회사 · 부서 · 설명을 넣어 사용자를 만든다(기존 JSP 화면에는 없던 기능). 가입과 같은 입력 검사를 하고, 승인된 USER 로 만들어져 바로 로그인된다. 아이디 · 메일 중복은 서버 응답으로 해당 칸에 알린다
- 환경설정 > 일반: 이메일을 고칠 수 있다(기존 화면은 읽기 전용). 형식 검사 뒤 칸을 벗어날 때와 저장할 때 `/api/user/profile/email-check` 로 다른 사용자가 쓰는지 확인한다. 내 이메일 그대로면 묻지 않는다
- 매니저 > 사용자 관리: 사용자 상세의 "정보 수정" 버튼(`UserEditDialog`) — 이름 · 메일 · 회사 · 부서 · 설명을 고친다(기존 JSP 화면에는 없던 기능). 자기보다 권한이 낮은 사용자에게만 버튼이 보이고(`canEditUser`), 서버도 같은 검사를 한다. 저장하면 목록과 상세를 다시 읽는다. 메일 중복은 "이미 사용 중인 이메일입니다."
- 매니저 > 사용자 관리: 사용자 상세에 "로그인 추가 인증(OTP)" 칸(`UserOtpPanel`) — 필수 여부, 인증 앱 / 이메일 코드 허용, 등록 상태 · 남은 복구 코드, OTP 초기화. 전역 설정이 꺼져 있으면 알려 준다.
- 관리자 > 내용 템플릿 관리(`/admin/content-templates`, `ContentTemplatesPage`): 메일 제목 · 본문 템플릿 목록 / 입력 / 미리보기(HTML 은 DOMPurify 로 정제해 sandbox iframe 에 보인다) / 삭제.
- 통합 테스트(`tests/integration`)와 화면 입력 테스트 서버는 `varsql.login.otp.enabled` 를 끈 상태로 돌린다.

## 4. 배포
- `backend/` 에서 `./gradlew :varsql-web:bootWar`: `../frontend/dist` 가 있으면 war 의 `WEB-INF/classes/static/app` 에 넣는다. `-PwithFrontend` 를 주면 먼저 `pnpm install --frozen-lockfile`, `pnpm build` 를 실행한다.
- 백엔드(`VarsqlWebMvcConfigurer`): `/app/assets/**` 1년 캐시, 그 밖의 `/app/**` 는 파일이 없으면 `index.html`(no-cache). 확장자가 있는 없는 파일은 404.
- 보안: `/app`, `/app/**` 는 정적 자원(permitAll). 화면 권한은 API 응답(401 / 403)으로 처리한다.
- 설치 모드(`AppInitFilter`): war 에 React 화면이 있으면 화면 요청을 `/app/setup` 으로, 없으면 기존 `/setup` 으로 보낸다.
- 컨텍스트 경로는 빌드 시 `.env` 의 `VITE_CONTEXT_PATH`(기본 `/varsql`)로 정해진다. 다른 경로로 배포하면 다시 빌드해야 한다.
- Docker: `Dockerfile` 을 node 22(frontend) → JDK 21(gradle wrapper) → Tomcat 10.1 로 바꿨다. 이 PC 에 docker 가 없어 이미지 빌드는 확인하지 못했다.

## 5. 남은 일
- 다국어(`/i18nMessage`): 화면 문구는 한국어만 있다. 미구현.
- 객체 메뉴 사용자 템플릿: 메타 정보(컬럼 목록)에서 고른 컬럼으로 템플릿 실행(기존 컬럼 그리드 메뉴)은 아직 없다. 객체 목록 메뉴만 있다(3.0.5).
- CSV 가져오기: 기존 서버도 처리기가 없었다(`csvImport` 가 null 반환). 화면에서 빼고, 서버는 NPE 대신 "not supported" 결과를 준다.
- 오래 걸리는 SQL 실행 취소: 브라우저 확인 못 함(단위 테스트만).
- JSP / 화면 전용 컨트롤러 정리: 완료(2026-12-23). 서버는 화면을 만들지 않고, 예전 화면 주소는 `/app/**` 로 보낸다(09 문서).

## 화면 입력 테스트 (Playwright, `frontend/tests/e2e`)

매니저 · 관리자 화면에 값을 직접 입력해 저장하고, 저장된 값을 API 로 다시 읽어 입력과 대조한다(입력 → 저장 → 다시 열어 화면 값 확인 → 수정 → 삭제). `pnpm test`(vitest)에는 들어가지 않는다.

- 실행: 테스트 서버(개발용 설치 경로 `backend/build/dev-varsql-apitest-home`, 포트 12348)를 띄운 뒤 `frontend` 에서
  - 빌드한 war 의 화면: `VARSQL_E2E_ORIGIN=http://127.0.0.1:12348 pnpm e2e`
  - 개발 서버의 화면: `VITE_PROXY_TARGET=http://127.0.0.1:12348 pnpm dev --host 127.0.0.1 --port 5336` 후 `pnpm e2e` (기본 주소 `http://127.0.0.1:5336`)
  - 일부만: `pnpm e2e manager-jobs`
- 계정: 연동 테스트 `00-setup` 이 만든 상태 파일(`VARSQL_IT_STATE`, 기본 `backend/build/dev-varsql-apitest-home/apitest-state.json`)의 관리자 계정으로 로그인한다. 계정 값은 저장소에 넣지 않는다. **사용자 데이터가 있는 서버에는 돌리지 않는다**(데이터를 만들고 지운다).
- 브라우저: 내려받지 않고 설치된 Chrome 을 쓴다(`channel: 'chrome'`). 결과(세션 · 실패 화면 · 추적)는 `backend/build/e2e` 에 둔다 — `frontend` 안에 두면 개발 서버가 파일 변경으로 보고 화면을 새로 고친다.
- 화면 언어는 로그인할 때 환경설정에서 한국어로 맞춘다(문구로 요소를 찾는다).
- 공통 도우미 `tests/e2e/support.ts`: `fillForm` / `readForm`(daracl form 입력 칸 `df_<이름>`), `runCrud`(목록 + 상세 화면 공통 흐름), `expectToast`(새로 뜬 알림만 센다), `transfer`(이동 목록), `apiGet` / `apiFind`(저장 값 대조).

| 파일 | 화면 |
| --- | --- |
| `admin-databases` | 관리자 Database 관리(탭 폼, 복사) |
| `admin-drivers` | 관리자 JDBC 제공자 관리 |
| `admin-ai` · `admin-ai-prompts` | 관리자 AI Provider · 모델 · 프롬프트(언어별 내용, 게시, 복사) |
| `accounts-permissions` | 가입 → 매니저 사용자 관리(승인 · 차단 · 비밀번호 초기화 · 거절) → 관리자 매니저 권한 · Database & 매니저 → 매니저 DB 그룹 DB · DB 그룹 & 사용자 → 사용자 상세(DB 차단 · 그룹에서 빼기) |
| `manager-db-groups` · `manager-glossary` | 매니저 DB 그룹관리 · 용어집 |
| `manager-boards-qna` | 매니저 게시판 관리(글 · 댓글) · Q&A 관리(답변) |
| `manager-tasks` · `manager-jobs` | 매니저 SQL Task · 데이터 Mig Task · 데이터 백업 · DDL 백업 · Task Job |
| `view-screens` | 매니저 DB 비교 · SQL 통계 · SQL 로그 · 실행 중인 SQL, 관리자 에러 로그 · APP 정보 · System 정보(조회) |

목록 화면의 **새로 만들기 · 복사 · 삭제(게시판은 글쓰기)** 버튼은 상세 영역에 둔다. 목록 도구 모음에는 목록에 대한 동작(승인 / 거절, 실행, 멈춤 등)만 둔다.
