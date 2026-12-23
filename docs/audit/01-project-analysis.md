# 프로젝트 구조 분석

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

## 구성

| 영역 | 내용 | 규모(git 추적 파일) |
|---|---|---|
| backend/varsql-core | DB 접속, 메타 정보, SQL 실행, 가져오기 / 내보내기, 템플릿, 설정 | Java 341 |
| backend/varsql-web | Spring Boot 3.5 웹(보안, REST API, JPA, 스케줄러, AI, WebSocket) | Java 514 |
| backend 리소스 | DB 별 메타 / DDL xml, 변경 스크립트, 메시지, 기존 JSP · 정적 자산 | xml 67, jsp 116, js 239 등 |
| frontend | React 19 + TypeScript + Vite 화면 | src 175, tests 69 |
| docs | 분석 · 전환 문서 | 11 |

기술: Java 21, Spring Boot 3.5.16, Spring Security 6, JPA(Hibernate) + QueryDSL 5.1.0 + MyBatis 3.5.19, Quartz, H2 2.5.252(내부 DB), JEXL 3.7.0, React 19, pnpm.

## 요청 처리 흐름

1. 화면(React, `/app/**` 정적 제공) → `/api/**` 호출(쿠키 세션, `X-Requested-With`, CSRF 쿠키 값을 헤더로).
2. Spring Security 필터: 설치 전이면 `AppInitFilter` 가 설치 화면으로만 보낸다. 설치 후에는 URL 접두사별 역할 검사.
3. 인터셉터: `/api/databases/**` 는 `DatabaseAuthInterceptor` 가 경로의 conuid 를 로그인 사용자의 배정 DB 목록과 대조하고 vconnid 를 요청 속성에 넣는다. `/api/manager/**` 는 `ManagerDbAuthInterceptor` 가 vconnid 파라미터 / taskId / jobUid 로 담당 DB 를 확인한다.
4. 컨트롤러(58 개) → 서비스 → JPA 저장소(내부 H2) 또는 `ConnectionFactory` 로 대상 DB 접속.
5. 응답은 HTTP 200 + `header.resultCode`. 예외는 `GlobalExceptionHandler` 가 JSON 으로 바꾼다.

## 인증 · 권한

- 폼 로그인(`/login_check`), BCrypt, 자동 로그인(영속 토큰, 7 일), SSO(설정 시), 세션 고정 방지(새 세션).
- 역할: ADMIN > MANAGER > USER > GUEST. conuid 는 로그인할 때마다 새로 만드는 값이라 URL 만으로 다른 사용자의 DB 를 가리킬 수 없다.

## 민감 데이터의 위치

| 데이터 | 저장 | 보호 |
|---|---|---|
| 사용자 비밀번호 | 내부 DB | BCrypt |
| 접속 DB 비밀번호, AI API 키 | 내부 DB | AES(설정의 키) — SEC-008 |
| 실행 SQL, 결과 | 대상 DB, 내보내기 파일, 로그 | SEC-007, SEC-009 |
| 백업 파일 | 설치 경로의 파일 | SEC-005 |

## 외부 연동

AI 제공자(HTTPS, 관리자가 등록한 주소), 메일(SMTP), 대상 DB(JDBC, 관리자가 올린 드라이버 jar).
