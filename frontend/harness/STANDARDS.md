# frontend 코드 규칙

VarSQL React 화면(`frontend/`)의 TypeScript 코드 규칙이다. `ui-common-harness/standards/CODING-STANDARDS.md`(Daracl UI 라이브러리 기준)의 구성을 따르되, 이 프로젝트는 **배포하는 라이브러리가 아니라 앱**이므로 UMD · `exports` · `window.Daracl` · SCSS · ui-style 항목은 없다. 근거는 2026-12-22 측정값(소스 173 · 테스트 69)이다.

점검: `node harness/scripts/check.mjs` (기준값 `harness/baseline.json`). 포맷 · import 순서는 eslint(`@daracl/lint-config`)가 강제한다.

## 0. 원칙

1. **요청 범위 안에서 주변 코드에 맞춘다.** 규칙을 이유로 요청하지 않은 파일을 재포맷 · 리네임 · 일괄 변환하지 않는다.
2. **디자인은 새 것(shadcn 계열), 동작은 기존 JSP 화면과 같게.** 기존 동작이 근거다. 바꿔야 하면 먼저 사용자에게 알린다.
3. 현재 코드 · 설정이 오래된 주석과 문서보다 우선하는 근거다. 파일 · 호출부를 실제로 확인한다.
4. 규칙이 충돌하거나 요구가 불명확하면 정하지 말고 사용자에게 묻는다.

## 1. 필수 (어기면 빌드 · 테스트 · 사용자 데이터가 깨진다)

| # | 규칙 | 측정 / 근거 |
| --- | --- | --- |
| M1 | `@ts-ignore` · `@ts-nocheck` · `@ts-expect-error` 를 쓰지 않는다 | 0건 (`check.mjs` 오류) |
| M2 | `var` 를 쓰지 않는다 | 0건 (`check.mjs` 오류) |
| M3 | `tsconfig.app.json` 의 `strict`, `noUnusedLocals`, `noUnusedParameters` 를 완화하지 않는다 | `pnpm typecheck` |
| M4 | `pnpm lint` 오류 0. 포맷은 eslint 가 정한다 (prettier 없음): 작은따옴표, 여러 줄 끝 쉼표, 화살표 함수 괄호, named import 정렬(perfectionist) | `@daracl/lint-config` 0.0.7, 편집 후 훅이 파일 단위로 확인 |
| M5 | **화면 문구는 `t('한국어 원문')`** 으로 쓰고 첫 인자는 글자 그대로(변수 · 템플릿 식 금지). 새 원문은 `src/common/i18n/locales/en · ja · zh.json` 에 같은 키로 넣고 값 자리 `{0}` 를 맞춘다 | `tests/common/i18n.test.ts` 가 강제. `/i18n-sync` |
| M6 | 생성물 · 외부 산출물을 직접 고치지 않는다: `dist/**`, `vendor/*.tgz`, `pnpm-lock.yaml`, `node_modules/**` | `.claude/settings.json` deny |
| M7 | HTML 문자열 삽입(`dangerouslySetInnerHTML`)은 DOMPurify 로 정제한 값만. 새 위치는 `harness/baseline.json` 의 `htmlInjectionAllow` 에 이유와 함께 등록 | 현재 `common/board/BoardPanel.tsx` 1곳 |
| M8 | 사용자 데이터 보호: 레이아웃은 `main.database.setting` 의 `varsqlLayoutConfig` 에만 저장한다. 기존 `layoutConfig`(Golden Layout)는 읽기 · 변환만 | docs/10, 사용자 결정 |
| M9 | 백엔드 호출은 `src/http/axios.ts` 의 `request` / `toForm` 을 쓴다(전송은 `@daracl/core` 의 Ajax. 끝날 때까지 기다리는 작업은 `loading` 옵션으로 작업 중 표시를 켠다. 새 창 · 클립보드 · 파일 받기 · 식별자도 `@daracl/core` 를 쓰는 공통 함수 `common/utils/popup` · `clipboard` · `uid`, `http/download` 로). 응답 `{header, body}` 는 `unwrapApiResult` 가 풀고 실패는 `ApiError` 로 던진다. CSRF 헤더(`varsql_ct`) · `X-Requested-With` 를 직접 만들지 않는다 | `src/http/` |

## 2. 권장 (새로 쓰거나 고치는 코드)

### 2.1 모듈 · 경로
- import 는 경로 별칭 `@/` 를 쓴다 (675곳, `../../` 0곳). 같은 폴더 안은 `./` 허용. 별칭을 바꾸면 `tsconfig.app.json` paths 와 `vite.config.ts` alias **두 곳**을 함께 고친다 (vitest 는 vite 설정을 공유).
- **named export 가 기본.** 라우트 대상 페이지 · 레이아웃 컴포넌트와 `React.lazy` 로 읽는 컴포넌트만 `export default` 를 쓴다 (현재 39개 파일, `router/index.tsx` 가 default 로 import). 다른 곳에 새 `export default` 를 만들지 않는다.
- 화면 영역별 API 함수는 그 영역의 `apis.ts`(또는 `apis/`)에 모은다. 컴포넌트에서 `request` 를 직접 흩어 쓰지 않는다.
- SQL 작업 화면의 컴포넌트(도구 > 컴포넌트보기에서 여는 패널: 용어집, History, 게시판, AI …)의 소스는 `src/pages/database/workspace/plugins/<모듈>/` 에 둔다. 모듈마다 폴더 하나. **새 컴포넌트는 (1) `plugins/<모듈>/` 폴더를 만들고 (2) 공통 부모 `WorkspaceComponent`(`plugins/core`)를 상속한 클래스에 `static meta`(이름 · 제목 · 처음 열 자리)와 `render()`, 필요하면 `init()` / `destroy()` 를 채우고 (3) `plugins/index.ts` 의 `WORKSPACE_COMPONENTS` 에 한 줄 더한다.** 메뉴(컴포넌트보기) · 패널 등록 · 제목 · 저장된 배치 되살리기는 이 표에서 나오므로 `index.tsx`, `WorkspaceMenuBar.tsx`, `layoutStorage.ts` 는 고치지 않는다. 훅은 `render()` 가 돌려주는 React 컴포넌트 안에서 쓴다. 편집기와 주고받을 값은 `aiEditorBridge` 처럼 작은 모듈로 잇는다(`@daracl/grid` 의 renderer 와 같은 방식: 공통 클래스 상속 + 이름 → 클래스 표).

### 2.2 화면 구성
- 공통 UI 는 `src/common/components/ui`(shadcn 방식: button, card, dialog, input, select …)를 먼저 쓴다. 새 UI 라이브러리를 들이지 않는다 (의존성 추가는 사용자 확인).
- 매니저 / 관리자 **목록은 `ListGrid`(@daracl/grid), 입력 form 은 `DaraFormView`(@daracl/form)**. form 으로 어려운 부분(두 목록 옮기기, 파라미터 행, 파일 올리기 …)만 React 로 (docs/10 3.0.3).
- 알림은 `sonner` 의 `toast`, 확인은 `confirmDialog`(`common/components/ConfirmDialog`). `window.alert` / `confirm` 을 쓰지 않는다.
- **너비 1024px 이상은 데스크톱 화면 그대로, 미만에서만 반응형**(메뉴는 서랍). 기준 훅 `useIsDesktop`(`common/hooks/useMediaQuery`).
- 상태: 화면 지역 상태는 React state, 화면 사이 공유는 zustand store(`src/stores`, 영역별 `store.ts`).
- 스타일은 Tailwind 클래스와 `cn()`(`common/utils/cn`). 다크 테마를 함께 확인한다. 스크롤 막대는 얇게(기존 규칙).

### 2.3 타입 · 이름
- 새 코드에서 `any` 를 쓰지 않는다 (현재 0건). `unknown` · 제네릭 · 구체 타입을 쓴다.
- `enum` 대신 `as const` 객체 + 파생 유니온 (현재 `enum` 0건, 예: `ResultCode`).
- 컴포넌트 · 타입 PascalCase, 함수 · 변수 camelCase, 상수 UPPER_SNAKE_CASE, boolean `is*/has*`. 컴포넌트 파일은 `PascalCase.tsx`, 유틸 · API 는 `camelCase.ts` / `kebab-case.ts`(주변 폴더에 맞춘다).
- `console.log` 를 남기지 않는다 (현재 0건). 복구 가능한 실패의 `console.warn` 은 허용.
- `eslint-disable` 은 한 줄 단위로, `--` 뒤에 이유를 적는다.

### 2.4 주석
- 새 주석은 한국어. 내보내는 함수 · 컴포넌트에는 한 줄 JSDoc(`/** … */`)으로 무엇을 하는지, 기존 화면과 맞춘 동작이면 그 근거를 적는다.

## 3. 테스트

- vitest 5 + happy-dom + Testing Library. 위치는 `tests/<영역>/<대상>.test.ts(x)` (영역 = `src/pages/<영역>` 또는 `common`, `http`). 공용 준비는 `tests/setup.tsx`, `tests/helpers.ts`.
- 로직을 고치면 그 영역 테스트를 함께 고치거나 추가한다. 화면 테스트는 문구를 한국어 원문으로 확인한다 (테스트 모드 언어는 `ko`).
- 테스트에서 실제 백엔드를 부르지 않는다. 화면 테스트는 그 영역의 `apis` 모듈을 `vi.mock('@/pages/<영역>/apis')` 로 바꾸는 방식이 기존 관례다 (무거운 편집기 · 그리드도 `vi.mock` 으로 대체).

## 4. 하지 않는 것

- 기존 `export default` 를 named 로 일괄 변환, 파일 일괄 재포맷 · 리네임.
- 원본 로컬 라이브러리(ui-grid, ui-grid-react, ui-layout …) 소스 수정. 필요하면 원본 저장소에서 고쳐 `pnpm pack` 한 tgz 를 `vendor/` 에 둔다 (`/update-vendor`).
- `pnpm install` / 의존성 추가 · 버전 변경을 사용자 확인 없이.
- 확인용으로 프로젝트 안에서 `pnpm build` (war 에 들어가는 `dist` 가 바뀐다). 확인은 `harness/scripts/temp-build.mjs`.
