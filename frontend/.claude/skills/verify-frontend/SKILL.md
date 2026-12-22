---
name: verify-frontend
description: VarSQL frontend 변경을 lint · 타입체크 · 테스트 · 빌드로 검증한다. 빌드는 dist 와 작업 트리를 건드리지 않도록 임시 사본에서 한다. 수정 후 확인, 빌드 가능 여부 점검, 작업을 마치기 전 최종 확인에 사용한다.
---

# frontend 검증

`$ARGUMENTS` 에 영역(예: `workspace`, `manager`)이 있으면 그 영역 테스트를 먼저 돌린 뒤 전체를 돌린다.

## 1. 단계

| 단계 | 명령 | 비고 |
| --- | --- | --- |
| 점검 | `node harness/scripts/check.mjs` | 오류 0 이 기준. 도구 미설치면 여기서 멈추고 보고 |
| lint | `pnpm lint` | 포맷 오류는 고친 파일에만 `pnpm exec eslint --fix <파일>` (전체 `--fix` 금지 — 관계없는 파일이 바뀐다) |
| 타입 | `pnpm typecheck` | |
| 테스트 | `pnpm test tests/<영역>` → `pnpm test` | i18n 테스트가 실패하면 `/i18n-sync` |
| 빌드 | `node harness/scripts/temp-build.mjs` | 임시 사본에서 `tsc -b && vite build`. 결과 크기 상위 10개를 보여 준다 |
| 화면 | 아래 2절 | 실제로 확인한 경우에만 "확인함"으로 적는다 |

- 프로젝트 안에서 `pnpm build` 를 돌리지 않는다 (war 에 들어가는 `dist` 가 바뀐다). 사용자가 war 를 만들려고 요청할 때만.
- `temp-build` 에 `pnpm …` 을 넘기지 않는다. 스크립트 이름(`-- build`, `-- test`)이나 도구 명령(`-- vite build`)을 준다. 종료 코드 3 은 원본 `node_modules` 가 바뀌었다는 뜻이다 — 즉시 사용자에게 알리고 `pnpm install --frozen-lockfile --offline` 으로 다시 연결할지 묻는다.

## 2. 화면 확인 (필요할 때)

- 백엔드가 떠 있는지 사용자에게 확인한다. 직접 띄우거나 `bootWar` 를 돌리기 전에 `AGENTS.md` 의 "브라우저 확인" 주의(war 덮어쓰기, H2 `CHECKPOINT SYNC`, 개발용 설치 경로)를 따른다.
- 개발 서버: `VITE_PROXY_TARGET=http://127.0.0.1:<백엔드 포트> pnpm dev --host 127.0.0.1` (백그라운드로 띄우고, 끝나면 내가 띄운 프로세스만 멈춘다).
- 브라우저는 `127.0.0.1` 로만 연다. 데스크톱(≥1024px)과 좁은 화면, 다크 테마를 함께 본다. 콘솔 오류를 확인한다.

## 3. 보고

- 실행한 명령과 결과(통과 / 실패 / 건수)를 표로 정리한다.
- **검증하지 못한 것**과 이유를 반드시 적는다 (도구 미설치, 백엔드 없음, 화면 미확인).
- 실패하면 원인이 이번 변경인지 기존 문제인지 구분한다. `git stash` 는 쓰지 않는다 — 사용자 변경과 섞일 수 있다. 변경 전 커밋을 `git worktree` 나 `git show <커밋>:<파일>` 로 비교한다.
