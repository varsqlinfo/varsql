---
name: check-frontend
description: VarSQL frontend 의 현황을 점검한다. 충돌 표시, 금지 패턴(@ts-ignore, var), vendor tgz 와 설치 버전 불일치, 도구 미설치, .env 경로, 다국어 사전 키, 미커밋 변경, dist 가 오래되었는지 확인할 때, "지금 어떤 상태야" 류의 요청에 사용한다. 파일을 수정하지 않는다.
---

# frontend 현황 점검

## 1. 실행

```bash
node harness/scripts/check.mjs          # 오류가 있으면 종료 코드 1
git log -3 --oneline
```

## 2. 해석

| 구분 | 항목 | 의미 / 다음 행동 |
| --- | --- | --- |
| 오류 | 충돌 표시 | `git grep -nE "^(<{7}\|>{7}) "` 로 위치 확인 후 사용자와 해결 방법을 정한다 |
| 오류 | `@ts-ignore` 류 · `var` | 위치를 보여 주고 타입 / `const` · `let` 로 고칠지 묻는다 |
| 오류 | vendor 파일 없음 · package.json 과 overrides 불일치 | `/update-vendor` 절차가 중간에 멈춘 상태. 두 파일의 tgz 이름을 맞춰야 한다 (사용자 확인) |
| 오류 | 설치되지 않음 / 도구 없음 | `pnpm install` 필요. **사용자 확인 후** 실행한다 |
| 오류 | 다국어 사전 키 불일치 | `/i18n-sync` |
| 경고 | 설치 ≠ 선언 버전 | vendor 를 바꾼 뒤 `pnpm install` 을 하지 않음. 사용자 확인 후 설치 |
| 경고 | `console.log` · `any` · 허용 밖 `dangerouslySetInnerHTML` | 새로 들어온 것인지 `git diff` 로 확인. HTML 삽입은 DOMPurify 정제 여부를 확인하고 `harness/baseline.json` 등록을 제안 |
| 경고 | CRLF | 이 프로젝트는 LF. 누가 바꿨는지 확인하고, 내 변경이 아니면 건드리지 않는다 |
| 경고 | 미커밋 변경 | 누가 만든 변경인지 `git diff --stat` 으로 확인. 내가 만든 것이 아니면 건드리지 않는다 |
| 정보 | 쓰이지 않는 vendor tgz | 이전 버전. 삭제는 사용자가 요청할 때만 |
| 정보 | dist 가 오래됨 / 없음 | war 를 만들 계획이면 `pnpm build` 또는 `-PwithFrontend` 가 필요하다고 알린다 |

## 3. 보고

- 한 줄 요약(이상 없음 / 오류 N / 경고 N)과 **조치가 필요한 항목**을 우선순위로 정리한다.
- 점검 결과만 보고하고 **수정은 사용자가 요청할 때** 한다.
- 점검하지 못한 것(도구 미설치 등)은 따로 적는다.
