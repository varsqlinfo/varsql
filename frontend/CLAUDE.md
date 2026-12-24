<!-- managed by varsql frontend harness (ui-common-harness templates/CLAUDE.project.md.tpl 형식). 프로젝트 고유 내용은 맨 아래 "프로젝트 고유 지침" 구역에 추가한다. -->
# CLAUDE.md

이 파일은 Claude Code 가 `varsql-frontend`(VarSQL React 화면)에서 작업할 때 따르는 지침이다.

공통 작업 지침과 환경 독립적인 실행 원칙: @AGENTS.md

## 응답 언어 · 스타일

- 모든 응답과 코드 주석은 한국어로 작성한다. 코드, 변수명, API 명칭, 에러 메시지 원문은 그대로 둔다.
- 간결하게 답하고, 변경 후에는 **무엇을 어떻게 검증했는지**를 함께 알린다. 검증하지 못한 것은 못 했다고 적는다.
- 커밋 · 푸시 · 파일 삭제 · 배포는 사용자가 요청할 때만 한다.

## 프로젝트 개요

- 패키지 `varsql-frontend` v2.0.0 · React 19 + TypeScript 5.9(strict) · 빌드 Vite 8 · 패키지 관리자 pnpm 12 · 테스트 vitest 5(happy-dom)
- JSP 화면을 대체한다. 백엔드는 REST API(`{컨텍스트}/api/**`, 응답 `{header, body}`)만 쓴다. 화면 경로 `{컨텍스트}/app/` (`.env` 의 `VITE_*`)
- 저장소: `../backend`(Spring Boot 3, Gradle 루트) + `frontend/`. `bootWar` 가 `frontend/dist` 를 war 의 `static/app` 에 넣는다
- 디렉터리: `src/{http, stores, router, layouts, common, pages/<영역>}`, `tests/<영역>`, `vendor/`(로컬 라이브러리 tgz), `harness/`(점검 · 임시 빌드 · 규칙)
- 로컬 라이브러리: `@daracl/grid`, `@daracl/grid-react`, `@daracl/sql-parser`, `@daracl/cron-builder`, `@daracl/layout` — 원본은 수정하지 않고 `pnpm pack` tgz 를 `vendor/` 에 둔다
- 상세 문서: `../docs/10-FRONTEND.md`(구성 · 구현 현황 · 남은 일), `../docs/09-REST-API.md`, `../docs/08-BOOT3-MIGRATION-LOG.md`

## 명령어

| 명령 | 내용 |
| --- | --- |
| `pnpm dev --host 127.0.0.1` | 개발 서버 `http://127.0.0.1:5334/varsql/app/` (백엔드 프록시: `VITE_PROXY_TARGET`). 쿠키 충돌을 피하려고 `localhost` 대신 127.0.0.1 |
| `pnpm lint` / `pnpm lint:fix` | eslint (`@daracl/lint-config`) |
| `pnpm typecheck` | `tsc -b` |
| `pnpm test` | vitest 한 번 실행 (`pnpm test tests/<영역>` 으로 일부만) |
| `pnpm verify` | lint → typecheck → test |
| `pnpm check` | 하네스 점검 (`harness/scripts/check.mjs`, 오류 시 종료 코드 1) |
| `pnpm e2e` | Playwright 화면 입력 테스트(`tests/e2e`, 매니저 · 관리자 전 화면). 테스트 서버가 떠 있어야 한다 — `../docs/10-FRONTEND.md` "화면 입력 테스트" |
| `node harness/scripts/temp-build.mjs [-- <스크립트>]` | 임시 사본에서 `build`(기본) 실행. `dist` · 작업 트리 불변 |
| `pnpm build` | 실제 `dist` 생성 — **war 를 만들 때만, 사용자 요청 시** |

스킬: `/check-frontend`(현황 점검), `/verify-frontend`(검증), `/i18n-sync`(다국어 사전), `/update-vendor`(로컬 라이브러리 tgz 교체, 사용자만 실행). 에이전트: `frontend-reviewer`(변경 검토, 읽기 전용).

## 코드 스타일

- 포맷은 **eslint 가 정한다 (prettier 없음)**: 작은따옴표, 여러 줄 끝 쉼표, 화살표 함수 괄호 항상, named import 정렬. 줄바꿈 LF.
- `src` · `tests` · `harness` · `.claude` 의 `.ts/.tsx/.mjs` 를 고치면 **PostToolUse 훅이 그 파일만 eslint 로 확인**한다 (오류면 피드백, 경고와 사전에 없는 `t()` 원문은 안내만). 포맷 오류는 `pnpm exec eslint --fix <파일>`.
- 작업과 관계없는 파일을 재포맷하지 않는다.

## 코드 규칙 (요약 — 전체는 `harness/STANDARDS.md`)

- **필수**: `@ts-ignore` 류 · `var` 금지, strict 완화 금지, `pnpm lint` 오류 0.
- **필수**: 화면 문구는 `t('한국어 원문')`(첫 인자는 글자 그대로). 새 원문은 `src/common/i18n/locales/en · ja · zh.json` 에 같은 키로 추가 — 테스트가 강제한다 (`/i18n-sync`).
- **필수**: `dist/**`, `vendor/**`, `pnpm-lock.yaml`, `node_modules/**` 를 직접 고치지 않는다. HTML 삽입은 DOMPurify 정제 값만.
- **필수**: 백엔드 호출은 `src/http/axios.ts` 의 `request` / `toForm` 과 영역별 `apis.ts` (전송은 `@daracl/core` 의 Ajax, 작업 중 표시는 `request` 의 `loading` 옵션). 레이아웃은 `varsqlLayoutConfig` 에만 저장(기존 `layoutConfig` 덮어쓰기 금지).
- **권장**: import 는 `@/`. named export 가 기본이고 `export default` 는 라우트 페이지 · 레이아웃 · lazy 컴포넌트만. `any` · `enum` · `console.log` 를 새로 쓰지 않는다.
- **권장**: 공통 UI 는 `common/components/ui`(shadcn 방식). 매니저 / 관리자 목록은 `ListGrid`, 입력은 `DaraFormView`. 알림은 `toast`(sonner), 확인은 `confirmDialog`. 1024px 이상은 데스크톱 그대로, 미만만 반응형(`useIsDesktop`).
- **동작은 기존 JSP 화면과 같게, 디자인은 새 것으로.** 기존 동작과 다르게 만들어야 하면 먼저 알린다.

## 공통 규칙

1. **작업 전에** `git status`, `git log -3`. 사용자(다른 사람)의 미커밋 변경 — 특히 `../backend` — 은 건드리지 않는다.
2. **생성물은 직접 수정하지 않는다**: `dist/**`, `vendor/*.tgz`, `pnpm-lock.yaml`.
3. **의존성 설치 · 변경과 vendor tgz 교체는 사용자 확인 후.** 설치되지 않은 도구가 있으면 "검증하지 못함"으로 보고한다.
4. 빌드 확인은 **임시 사본**(`harness/scripts/temp-build.mjs`). 임시 사본에서 pnpm · npm 을 부르지 않는다 (원본 `node_modules` 링크가 깨진다 — 2026-12-22 발생).
5. 로직을 고치면 `tests/<영역>` 테스트를 함께 고치거나 추가한다.
6. 브라우저 확인은 `127.0.0.1` 로만. 사용자가 띄운 서버 · war 를 덮어쓰거나 멈추지 않는다 (AGENTS.md "브라우저 확인").
7. 변경을 마친 뒤 `pnpm verify` 와 `pnpm check` 로 확인한다.

## 프로젝트 고유 지침

<!-- harness:custom-start -->
(여기에 이 프로젝트에만 해당하는 규칙을 적는다. 하네스 문구를 갱신해도 이 구역은 유지한다.)

- **SQL 작업 화면의 컴포넌트(도구 > 컴포넌트보기에서 여는 패널)는 모두 `src/pages/database/workspace/plugins/<모듈>/` 에 소스를 둔다** (용어집 `glossary`, History `history`, 게시판 `board`, AI `ai`). 새 컴포넌트는 `plugins/core` 의 `WorkspaceComponent` 를 상속해 `plugins/index.ts` 의 `WORKSPACE_COMPONENTS` 에 올린다 — 순서는 `harness/STANDARDS.md` 2.1.
<!-- harness:custom-end -->
