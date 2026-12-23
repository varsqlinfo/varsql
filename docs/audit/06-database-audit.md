# DB · 트랜잭션 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

내부 DB(H2) 스키마는 변경 스크립트(varsql_0 ~ 6)로 관리된다. 이번 작업에서 추가한 VTERD / VTERD_HISTORY 는 저장 시 버전 비교로 동시 수정을 막는다.

테이블별 설계, 엔티티와 DDL 의 일치, 실행 계획, 트랜잭션 전파 / 롤백 전수는 검토하지 못했다.

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| DB-001 | MEDIUM | SUSPECTED | P2 | 테이블 57 개에 인덱스 3 개, 외래 키 6 개뿐이다 |
| DB-002 | LOW | CONFIRMED | P3 | Hibernate SQL 출력이 기본으로 켜져 있다 |

## 상세

### DB-001 테이블 57 개에 인덱스 3 개, 외래 키 6 개뿐이다

| 항목 | 내용 |
|---|---|
| 분류 | DATABASE |
| 위험도 | MEDIUM |
| 검증 상태 | SUSPECTED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/src/main/resources/config/db/** |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | 전체 |
| 문제 내용 | 스키마 스크립트의 `CREATE TABLE` 57, `CREATE INDEX` 3, `FOREIGN KEY` 6. SQL 이력 / 통계 / 로그 / 쪽지처럼 계속 쌓이고 사용자 · DB · 기간으로 조회하는 테이블에 조회용 인덱스가 없을 가능성이 높다. 참조 무결성은 대부분 애플리케이션이 맡는다. |
| 발생 원인 | 초기 설계. |
| 발생 조건 | 데이터가 쌓인 뒤. |
| 영향 범위 | 목록 / 통계 조회 지연, 고아 데이터. |
| 검증 방법 / 결과 | 스크립트 집계만 했다. 테이블별 조회 조건 대조와 실행 계획 확인은 하지 않았다. |
| 개선 방안 | 이력 / 통계 / 로그 테이블부터 조회 조건(vconnid, viewid, 일자)에 맞춘 인덱스 추가, 삭제 시 하위 데이터 정리 규칙 점검. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P2 |
| 관련 문제 | - |

### DB-002 Hibernate SQL 출력이 기본으로 켜져 있다

| 항목 | 내용 |
|---|---|
| 분류 | DATABASE |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/src/main/resources/config/hibernate.properties |
| 클래스 / 메서드 | hibernate.show_sql / format_sql / use_sql_comments = true |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 모든 내부 SQL 을 형식화해 출력한다. |
| 발생 원인 | 개발 설정이 기본값. |
| 발생 조건 | 운영. |
| 영향 범위 | 로그 양 증가, 성능 저하. |
| 검증 방법 / 결과 | 설정 확인. |
| 개선 방안 | 기본 false, 개발 프로필에서만 켠다. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-007 |
