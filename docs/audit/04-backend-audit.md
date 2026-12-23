# 백엔드 품질

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

## 확인한 것

- 계층: 컨트롤러 58 → 서비스 55 → 저장소 구조가 일관된다. 컨트롤러는 대체로 얇다(예외: FileDownloadController, AppSetupController 가 저장소 / 설정을 직접 다룬다).
- 응답 규칙(HTTP 200 + resultCode)과 예외 처리(GlobalExceptionHandler)가 공통화되어 있다.
- 권한 검사가 URL 규칙 + 인터셉터 + 서비스 내부 검사 세 곳에 나뉘어 있다. `@PreAuthorize` 는 한 곳도 쓰지 않는다(`@EnableMethodSecurity` 는 켜져 있음). 새 경로를 추가할 때 인터셉터 조건에서 빠지기 쉽다 — SEC-005 가 그 예다.
- 정적 싱글턴(`Configuration.getInstance()`, `ConnectionFactory.getInstance()`, `PasswordCryptionFactory`)에 대한 의존이 넓어 단위 테스트가 어렵다.
- `VarsqlAuthenticationProvider.supports` 가 항상 true 를 돌려준다(모든 인증 토큰 종류를 받음). 현재 체인에서는 문제를 만들지 않으나 의도를 좁히는 편이 안전하다.
- `@Transactional` 58 곳. 서비스 메서드별 적용 타당성은 전수 검토하지 않았다.

## 관련 문제

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| SEC-005 | MEDIUM | CONFIRMED | P1 | 매니저 백업 파일 다운로드가 담당 DB 를 확인하지 않는다(IDOR) |
| SEC-007 | MEDIUM | CONFIRMED | P1 | 예외 발생 시 요청 파라미터 전체를 로그에 남기고, 기본 로그 수준이 debug 다 |
| BUG-001 | MEDIUM | CONFIRMED | P2 | SQL 실행 취소 때마다 스레드 풀을 만들고 닫지 않는다 |
| BUG-002 | LOW | CONFIRMED | P3 | 사용자 차단: 대상 권한이 더 높아 아무것도 바꾸지 않아도 성공으로 응답한다 |
| BUG-003 | LOW | CONFIRMED | P3 | 예외 무시 · 콘솔 출력이 남아 있다 |
| BUG-004 | LOW | SUSPECTED | P3 | 사용자 파일 상세의 한 분기만 업로드 루트를 붙이지 않고 파일을 연다 |

## 미검증

Bean 범위 / 스레드 안전성 전수, 순환 참조, Deprecated API, 사용하지 않는 클래스, 메서드 복잡도(도구 미실행).
