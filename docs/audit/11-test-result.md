# 빌드 · 테스트 결과

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

검수 당일(2026-12-22) 실행한 것만 적는다.

| 명령 | 결과 |
|---|---|
| `./gradlew test --offline` (backend, JDK 21) | 종료 코드 0 (ERD 작업 후 실행) |
| `./gradlew :varsql-web:bootWar` (별도 출력 경로) | 성공 |
| `npx eslint src tests` | 오류 0 |
| `npx tsc -b`, `npx tsc --noEmit -p tsconfig.app.json` | 통과 |
| `npx vitest run` | 70 파일, 360 통과 · 2 건너뜀 (부하 상황에서는 1 건씩 흔들림 — BUG-005) |
| `node harness/scripts/check.mjs` | 오류 0 · 경고 1 · 정보 4 |
| `node harness/scripts/temp-build.mjs` | 성공 |
| 연동 테스트(tests/integration, 테스트 서버) | 12 파일 통과 (ERD 추가 직후 실행) |
| FileUtils 정규화 확인(임시 Java 프로그램) | `..` 제거 확인 — SEC-017 |

## 실행하지 않은 것

- 이번 검수에서 찾은 문제의 재현 테스트 작성
- 보안 동적 검사(ZAP), 동시성 / 대용량 / 성능 시험
- 정적 분석 · 의존성 · 비밀 값 검사 도구(설치되어 있지 않음)
- Docker 이미지 빌드
