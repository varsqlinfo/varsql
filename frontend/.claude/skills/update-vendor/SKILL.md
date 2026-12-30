---
name: update-vendor
description: npm 에 아직 없는 로컬 라이브러리를 원본 저장소에서 pack 해서 frontend/vendor 의 tgz 로 설치한다(@daracl 라이브러리는 2026-12-30 부터 모두 npm 을 쓰므로 예외일 때만). 다른 저장소에서 빌드하고 의존성을 바꾸므로 사용자가 직접 실행한다.
disable-model-invocation: true
---

# vendor tgz 교체

> `@daracl/*` 라이브러리는 모두 npm 에서 설치한다(`pnpm add @daracl/<이름>@<버전>`). 이 절차는 npm 에 올리기 전의 버전을 급히 써야 할 때만 쓴다. `vendor/` 폴더는 없으면 만든다.

`$ARGUMENTS` 는 바꿀 라이브러리(예: `ui-grid`, `@daracl/layout`)다. 절차의 근거는 `../docs/10-FRONTEND.md` 2.1절과 `pnpm-workspace.yaml` 주석이다.

**원본 저장소의 소스는 고치지 않는다.** 원본에서 고쳐야 할 것이 있으면 그 저장소의 지침(`CLAUDE.md` / `AGENTS.md`)을 따로 확인하고 사용자에게 알린다.

## 0. 시작 전

- `git status` 로 frontend 와 원본 저장소의 상태를 본다. 원본에 미커밋 변경이 있으면 그 변경이 tgz 에 들어간다는 것을 사용자에게 알린다.
- 원본 위치는 `pnpm-workspace.yaml` 의 주석에 있다. 개인 경로이므로 공유 문서 · 설정에 새로 적지 않는다.

## 1. pack (원본 저장소에서)

```bash
cd <원본> && pnpm build && pnpm pack --pack-destination <frontend>/vendor
```

- `@daracl/grid-react` 는 `@daracl/grid` 에 의존하므로 grid 를 바꾸면 grid-react 도 같은 grid 로 맞춘다.

## 2. 참조 바꾸기

- `package.json` 의 `dependencies` 값과 `pnpm-workspace.yaml` 의 `overrides` 값을 **둘 다** 새 tgz 파일명으로 바꾼다.
- `node harness/scripts/check.mjs` — "package.json 과 overrides 가 다름", "파일이 없음" 오류가 없어야 한다.

## 3. 설치 · 검증

```bash
pnpm install                 # lockfile 이 바뀐다
node harness/scripts/check.mjs   # 설치 ≠ 선언 경고가 사라져야 한다
pnpm verify
node harness/scripts/temp-build.mjs
```

- `vite.config.ts` 의 `dedupe` 에 `@daracl/grid` 가 있다 — 두 그리드 코어가 섞이지 않는지 빌드 결과에서 확인한다.

## 4. 보고

바꾼 tgz(이전 → 새 버전), `package.json` · `pnpm-workspace.yaml` · `pnpm-lock.yaml` 변경, 검증 결과를 알린다. 이전 tgz 는 지우지 않고 목록만 알린다 (삭제는 사용자 요청 시). **커밋하지 않는다.**
