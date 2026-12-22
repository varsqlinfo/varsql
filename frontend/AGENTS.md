# frontend 작업 지침 (공통)

VarSQL React 화면(`frontend/`)에서 작업하는 모든 코딩 에이전트(Claude Code, Codex …)가 따르는 지침이다. Claude Code 전용 내용은 `CLAUDE.md`, 코드 규칙은 `harness/STANDARDS.md`, 하네스 구성은 `harness/README.md`.
구성은 `ui-common-harness`(Daracl UI 공통 하네스)를 이 앱 하나에 맞게 옮긴 것이다.

## 환경 독립성

- 개인 사용자명, 드라이브, 홈 경로, 특정 Node.js 설치 경로나 버전 관리자를 공유 파일(이 문서, `harness/`, `.claude/settings.json`)에 넣지 않는다. 개인 설정은 `.claude/settings.local.json`(git 제외)에 둔다.
- 경로는 스크립트 위치 기준으로 계산한다 (`harness/scripts/lib/common.mjs`). 실행 위치(cwd)에 의존하지 않는다.
- Node.js 는 `package.json` 의 `engines`(`^20.19.0 || >=22.12.0`), 패키지 관리자는 `packageManager`(pnpm) 와 `pnpm-lock.yaml` 을 따른다. Windows PowerShell 에서 `pnpm.ps1` 이 막히면 `pnpm.cmd` 를 쓴다. 전역 PATH · 실행 정책 · 개인 에이전트 설정을 자동으로 바꾸지 않는다.
- 실행 계정 · PATH · 권한 문제는 코드 오류와 구분해서 보고한다.

## 작업과 검증

- 설명과 새 주석은 한국어로 쓴다. 코드 · 식별자 · 명령 · 로그 원문은 그대로 둔다.
- 수정 전에 `git status`, `git log -3` 로 상태를 본다. 저장소는 `backend/` + `frontend/` 이고 **다른 사람(사용자)의 미커밋 변경이 있을 수 있다.** 내가 만들지 않은 변경은 건드리지 않는다.
- 관련 코드와 공용 모듈(`src/common`, `src/http`)을 먼저 읽는다. 기존 동작과 코드 스타일을 유지하고 요청 밖의 리팩터링 · 재포맷을 하지 않는다.
- 검증 순서: `pnpm lint` → `pnpm typecheck` → `pnpm test` (한 번에 `pnpm verify`). 빌드 확인은 **임시 사본**에서 `node harness/scripts/temp-build.mjs` 로 한다. 프로젝트 안 `pnpm build` 는 war 에 들어가는 `dist` 를 바꾸므로 사용자가 요청할 때만 한다.
- 임시 사본에서 pnpm · npm 을 부르지 않는다. pnpm 은 실행 전에 연결된 원본 `node_modules` 의 링크를 임시 경로로 바꿔, 임시 폴더를 지우면 원본이 깨진다 (temp-build 가 막는다. 깨졌다면 `pnpm install --frozen-lockfile --offline` 으로 다시 연결).
- 의존성 설치 · 추가 · 버전 변경, `vendor/` tgz 교체는 사용자 확인 후에 한다. 설치되지 않은 도구가 있으면 "검증하지 못함"으로 보고한다.
- 커밋 · 푸시 · 파일 삭제 · 배포는 사용자가 요청한 경우에만 한다.
- 변경 파일, 실행한 검증과 결과, 실행하지 못한 검증과 이유를 보고한다.

## 브라우저 확인 (실제 백엔드)

- 백엔드는 `backend/` 에서 만든 war 를 개발용 설치 경로(`backend/build/dev-*`)로 띄운다. `~/.varsql` 을 쓰지 않는다 (docs/10 2절).
- 브라우저는 **`127.0.0.1`** 로 연다. `localhost` 의 다른 포트 VarSQL 을 열면 같은 쿠키(VSQLJSID, path `/varsql`)를 덮어써 사용자의 서버 세션이 끊긴다.
- 서버가 `backend/varsql-web/build/libs` 의 war 로 떠 있을 때 `bootWar` 를 돌리면 war 가 덮어써져 서버가 깨진다. 빌드 전에 H2 `CHECKPOINT SYNC` 후 서버를 멈추고, 빌드 뒤 다시 띄운다. 강제 종료하면 그 실행의 H2 쓰기가 사라질 수 있다.
- 사용자가 띄운 서버 · 브라우저 탭을 멈추거나 덮어쓰지 않는다. 내가 띄운 프로세스만 멈춘다.
