# frontend 하네스

VarSQL React 화면(`frontend/`)을 코딩 에이전트(Claude Code, Codex)와 함께 다루기 위한 작업 하네스다.
Daracl UI 공통 하네스(`ui-common-harness`)의 구성(지침 · 점검 · 임시 빌드 · 권한 · 훅 · 스킬 · 리뷰 에이전트)을 **앱 하나**에 맞게 옮겼다. SCSS · ui-style · UMD 배포 · 여러 저장소 관련 기능은 이 프로젝트에 해당하지 않아 뺐다.

## 구성

```
frontend/
  CLAUDE.md                     Claude Code 지침 (명령 표, 규칙 요약, 맨 아래 고유 지침 구역)
  AGENTS.md                     모든 에이전트 공통: 환경 독립성, 작업 · 검증, 브라우저 확인 주의
  harness/
    README.md                   이 문서
    STANDARDS.md                코드 규칙 (필수 / 권장 / 테스트 / 하지 않는 것)
    baseline.json               점검 기준값 (필수 도구, HTML 삽입 허용 목록, 사전 언어, .env 키)
    scripts/
      check.mjs                 점검 (오류 시 종료 코드 1, --json)
      temp-build.mjs            임시 사본에서 빌드 / 테스트 (dist · 작업 트리 불변)
      lib/common.mjs            공용 유틸
  .claude/
    settings.json               권한(검사 명령 허용, 생성물 수정 · publish · push 거부)과 훅 연결
    hooks/lint-check.mjs        편집한 파일만 eslint 로 확인 + 사전에 없는 t() 원문 안내
    skills/                     check-frontend · verify-frontend · i18n-sync · update-vendor
    agents/frontend-reviewer.md 변경 검토 (읽기 전용)
```

## 명령

| 명령 | 내용 |
| --- | --- |
| `pnpm check` (= `node harness/scripts/check.mjs [--json]`) | 충돌 표시, 금지 패턴, CRLF, vendor tgz 일관성 · 설치 버전, 도구 설치, Node 버전, `.env` 경로, 다국어 사전 키, 미커밋 변경, dist 최신 여부 |
| `pnpm verify` | `pnpm lint && pnpm typecheck && pnpm test` |
| `node harness/scripts/temp-build.mjs [--keep] [-- <스크립트 이름 \| 도구 명령>]` | 기본 `build`. 앱 버전은 `../backend/gradle/libs.versions.toml` 에서 읽어 넘긴다 |

## 참고 하네스와 다른 점

| ui-common-harness | 여기 | 이유 |
| --- | --- | --- |
| 11개 프로젝트 inventory · audit | `check.mjs` 하나 | 대상이 한 앱 |
| SCSS 컴파일 훅(`style-check.mjs`) | eslint 훅(`lint-check.mjs`) | SCSS 없음(Tailwind). 포맷 · import 순서를 eslint 가 강제 |
| prettier 3계열, `check-standards` · `apply-config` | `@daracl/lint-config` + `pnpm lint` | prettier 없음 |
| `export default` 금지(공개 API) | 라우트 페이지 · 레이아웃 · lazy 컴포넌트만 허용 | 앱의 기존 관례(39개 파일) |
| `temp-build` 가 `npm run …` 실행 | **패키지 관리자를 부르지 않고** 스크립트 본문을 `.bin` 으로 직접 실행 | pnpm 12 가 연결된 원본 `node_modules` 링크를 임시 경로로 바꾼다 (2026-12-22 확인, `pnpm install --frozen-lockfile --offline` 으로 복구) |
| — | 다국어 사전 · `.env` 경로 · vendor tgz 점검 | 이 앱 고유의 실패 지점 |

## 기준을 바꿀 때

규칙이 바뀌면 `harness/STANDARDS.md`, `harness/baseline.json`, `CLAUDE.md` 요약, `frontend-reviewer` 를 **함께** 고친다.
