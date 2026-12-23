# 검수 결과 요약

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

## 이 검수의 한계(먼저 읽을 것)

- **전수 정독이 아니다.** 운영 Java 855 개 파일 중 직접 읽은 것은 약 40 개(인증 · 인가 · 업로드 · SQL 실행 · AI · 설정)이고, 나머지는 위험 패턴 검색으로만 봤다. 범위는 [13-audit-coverage.md](13-audit-coverage.md).
- **동적 재현을 하지 않았다.** 문제는 코드 추적으로 확인했다(예외: 업로드 경로 정규화 함수 실행, 기존 테스트 실행). "CONFIRMED" 는 "코드에 그렇게 되어 있음"을 뜻하고, 실제 공격 성립까지 시험했다는 뜻이 아니다.
- **자동 검사 도구를 쓰지 못했다.** Semgrep, Gitleaks, Dependency-Check, OSV-Scanner, Trivy, SpotBugs, ZAP 이 설치되어 있지 않고, 외부로 정보를 보내는 검사(pnpm audit, CVE 조회)는 승인 없이 실행하지 않았다.
- 문제가 발견되지 않은 영역이 안전하다는 뜻은 아니다.

## 집계

- 등록 33 건 = 실제 문제 31 건 + 오탐으로 판정 2 건
- 위험도(오탐 제외): CRITICAL 0 · HIGH 1 · MEDIUM 12 · LOW 13 · INFO 5
- 검증 상태: CONFIRMED 24 · SUSPECTED 3 · NOT_VERIFIED 4 · FALSE_POSITIVE 2
- 우선순위(오탐 제외): P0 0 · P1 7 · P2 8 · P3 16

CRITICAL(인증 우회, 대규모 유출) 과 P0 에 해당하는 문제는 찾지 못했다. 다만 위 한계 때문에 "없다"고 단정할 수 없다.

## 배포 전에 처리할 것(P1)

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| SEC-001 | HIGH | CONFIRMED | P1 | 공용 파일 업로드 API 에 권한 구분 · 파일 검증이 없다 |
| SEC-002 | MEDIUM | CONFIRMED | P1 | 업로드 / 요청 크기 제한이 모두 꺼져 있다 |
| SEC-003 | MEDIUM | CONFIRMED | P1 | 로그인 실패 횟수 제한 / 잠금이 없다 |
| SEC-004 | MEDIUM | CONFIRMED | P1 | 비밀번호 재설정 흐름의 여러 약점 |
| SEC-005 | MEDIUM | CONFIRMED | P1 | 매니저 백업 파일 다운로드가 담당 DB 를 확인하지 않는다(IDOR) |
| SEC-007 | MEDIUM | CONFIRMED | P1 | 예외 발생 시 요청 파라미터 전체를 로그에 남기고, 기본 로그 수준이 debug 다 |
| DEP-003 | INFO | NOT_VERIFIED | P1 | 의존성 취약점 자동 검사를 실행하지 못했다 |

## 좋게 확인된 것

- 역할별 URL 인가(/api/admin, /api/manager, /api/user, /api/databases, /api/guest)와 DB 접근 인터셉터(conuid 를 세션의 배정 목록과 대조), 매니저 담당 DB 검사가 있다.
- 비밀번호는 BCrypt, DB 접속 비밀번호 / AI 키는 암호화 저장. 설치 시 암호화 키를 새로 만든다.
- 템플릿(JEXL)은 제한 권한(RESTRICTED) + 기능 제한으로 격리되어 있다. XML 가져오기는 DTD / 외부 엔티티를 끈다.
- 화면의 HTML 삽입은 한 곳뿐이고 DOMPurify 를 거친다. 마크다운 링크는 주소를 검사한다. `eval`, `any`, `@ts-ignore` 가 없다.
- AI 대화는 사용자 + DB 단위로 분리되고, 생성 SQL 을 자동 실행하지 않는다.
- 사용자 파일 / 일반 첨부는 올린 사람(또는 관리자)만 내려받는다.
- 저장소 추적 파일에서 개인 키 · 토큰 형태의 비밀 값은 찾지 못했다(SEC-008 의 기본 암호화 키 제외).

## 전체 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| SEC-001 | HIGH | CONFIRMED | P1 | 공용 파일 업로드 API 에 권한 구분 · 파일 검증이 없다 |
| SEC-002 | MEDIUM | CONFIRMED | P1 | 업로드 / 요청 크기 제한이 모두 꺼져 있다 |
| SEC-003 | MEDIUM | CONFIRMED | P1 | 로그인 실패 횟수 제한 / 잠금이 없다 |
| SEC-004 | MEDIUM | CONFIRMED | P1 | 비밀번호 재설정 흐름의 여러 약점 |
| SEC-005 | MEDIUM | CONFIRMED | P1 | 매니저 백업 파일 다운로드가 담당 DB 를 확인하지 않는다(IDOR) |
| SEC-006 | MEDIUM | CONFIRMED | P2 | WebSocket 이 모든 출처를 허용하고 CSRF 채널 검사를 꺼 두었다 |
| SEC-007 | MEDIUM | CONFIRMED | P1 | 예외 발생 시 요청 파라미터 전체를 로그에 남기고, 기본 로그 수준이 debug 다 |
| SEC-008 | MEDIUM | CONFIRMED | P2 | DB 비밀번호 / AI 키 암호화 키의 기본값이 소스와 기본 설정에 들어 있다 |
| SEC-009 | MEDIUM | CONFIRMED | P2 | 사용자별 SQL 명령 통제가 없다(조회 건수만 제한) |
| SEC-010 | MEDIUM | CONFIRMED | P2 | AI SQL 도우미에 사용자별 사용량 / 비용 한도가 없고 스키마 정보가 외부로 나간다 |
| SEC-011 | LOW | CONFIRMED | P3 | 로그아웃이 GET 이고 CSRF 검사에서 빠져 있다 |
| SEC-012 | LOW | CONFIRMED | P3 | HSTS 를 끄고 세션 쿠키 Secure / SameSite 를 정하지 않았다 |
| SEC-013 | LOW | CONFIRMED | P3 | 설치 전에는 누구나 설치(관리자 계정 생성)를 실행할 수 있다 |
| SEC-014 | LOW | CONFIRMED | P3 | 게시판 이미지 업로드가 이미지 형식을 확인하지 않는다 |
| SEC-015 | INFO | SUSPECTED | P3 | data.sql 에 기본 계정(관리자 / 사용자)이 들어 있다 |
| SEC-016 | INFO | CONFIRMED | P3 | 메타 정보 / DDL 템플릿의 `${}` 치환 |
| SEC-017 | INFO | FALSE_POSITIVE | P3 | 업로드 경로 탈출(`..`) |
| SEC-018 | INFO | FALSE_POSITIVE | P3 | 기존 화면 경로의 CSRF 검사 제외 |
| BUG-001 | MEDIUM | CONFIRMED | P2 | SQL 실행 취소 때마다 스레드 풀을 만들고 닫지 않는다 |
| BUG-002 | LOW | CONFIRMED | P3 | 사용자 차단: 대상 권한이 더 높아 아무것도 바꾸지 않아도 성공으로 응답한다 |
| BUG-003 | LOW | CONFIRMED | P3 | 예외 무시 · 콘솔 출력이 남아 있다 |
| BUG-004 | LOW | SUSPECTED | P3 | 사용자 파일 상세의 한 분기만 업로드 루트를 붙이지 않고 파일을 연다 |
| BUG-005 | LOW | CONFIRMED | P3 | 화면 테스트 일부가 부하 상황에서 흔들린다 |
| BUG-006 | INFO | CONFIRMED | P2 | 스케줄 cron 의 `99` 가 유효한 값으로 통과한다 |
| DB-001 | MEDIUM | SUSPECTED | P2 | 테이블 57 개에 인덱스 3 개, 외래 키 6 개뿐이다 |
| DB-002 | LOW | CONFIRMED | P3 | Hibernate SQL 출력이 기본으로 켜져 있다 |
| PERF-001 | LOW | NOT_VERIFIED | P3 | 목록 API 의 페이지 크기 상한 |
| DEP-001 | MEDIUM | NOT_VERIFIED | P2 | querydsl 5.1.0 (com.querydsl) |
| DEP-002 | LOW | CONFIRMED | P3 | 쓰지 않는 xstream 이 api 의존성으로 노출된다 |
| DEP-003 | INFO | NOT_VERIFIED | P1 | 의존성 취약점 자동 검사를 실행하지 못했다 |
| ENV-001 | LOW | CONFIRMED | P3 | Docker 이미지가 root 로 실행되고 태그가 고정되어 있지 않다 |
| ENV-002 | LOW | CONFIRMED | P3 | 로그 전체 용량 상한이 없다 |
| ARCH-001 | INFO | NOT_VERIFIED | P3 | 쓰지 않는 기존 JSP / 정적 자산이 배포물에 남아 있다 |
