---
name: i18n-sync
description: 화면 문구 t('한국어 원문') 의 영어 · 일본어 · 중국어 사전(src/common/i18n/locales/en · ja · zh.json)을 맞춘다. 새 문구를 추가했거나, i18n 테스트가 실패했거나, 훅이 "사전에 없는 t() 원문" 을 알렸을 때 사용한다.
---

# 다국어 사전 맞추기

규칙은 `src/common/i18n/index.ts` 맨 위 주석과 `tests/common/i18n.test.ts` 가 기준이다.

- 원문(한국어)이 곧 키다. 한국어는 사전이 없다. `t('저장')` → `en.json` 의 `"저장"` 값.
- `t()` / `tn()` 의 첫 인자는 **글자 그대로**여야 한다 (변수 · 템플릿 식이면 테스트가 실패한다). 값은 `{0}`, `{1}` 자리로 넘긴다: `t('{0}개', count)`.
- 세 사전(en / ja / zh)은 **키 집합이 같아야** 하고, 각 값의 `{n}` 자리가 원문과 같아야 하며 빈 값은 안 된다.

## 1. 빠진 원문 찾기

```bash
pnpm test tests/common/i18n.test.ts     # 빠진 원문 · 글자 그대로가 아닌 호출 위치를 알려 준다
node harness/scripts/check.mjs           # 세 사전의 키 불일치
```

## 2. 추가

- 세 파일에 **같은 키를 같은 위치 규칙**으로 넣는다. 파일은 키 하나에 한 줄인 JSON 이다 — 기존 정렬 · 들여쓰기 · 줄바꿈(LF)을 유지하고 파일 전체를 다시 쓰지 않는다.
- 번역은 기존 사전의 용어를 따른다 (예: 같은 화면의 비슷한 문구를 `grep` 으로 찾아 용어를 맞춘다). VarSQL 고유 용어(SQL, DB, 스키마, 객체 …)는 기존 번역을 그대로 쓴다.
- 기존 JSP 화면 문구가 있던 기능이면 기존 메시지(`../backend/varsql-web/src/main/resources/nl/` 의 `messages_*.xml`, `label/label_*.xml`, `menu/menu_*.xml`)의 번역을 우선 참고한다.
- 많으면(수십 개) 추가할 키 목록과 번역 표를 먼저 보여 주고 확인받는다. 변환은 쉘 한 줄(`node -e`)이 아닌 스크립트 파일로 하고, 결과를 `git diff` 로 확인한다.

## 3. 확인 · 보고

```bash
pnpm test tests/common/i18n.test.ts
```

추가한 키 수, 번역이 애매해서 확인이 필요한 문구를 보고한다.
