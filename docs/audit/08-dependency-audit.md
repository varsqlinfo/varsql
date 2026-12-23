# 의존성 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

## 주요 버전(backend/gradle/libs.versions.toml)

Spring Boot 3.5.16, QueryDSL 5.1.0, MyBatis 3.5.19, H2 2.5.252, POI 5.4.1, commons-compress 1.27.1, commons-text 1.13.0, commons-io 2.18.0, commons-beanutils 1.11.0, jsoup 1.18.3, xstream 1.4.21, JEXL 3.7.0, Guava 33.4.0.

- 저장소는 mavenCentral 만 쓴다. HTTP 저장소, SNAPSHOT, 동적 버전은 없다.
- 프런트는 pnpm-lock.yaml 로 고정되고, 로컬 라이브러리는 `vendor/*.tgz` 로 관리한다.
- **CVE 대조는 하지 않았다**(DEP-003). 아래 버전 관련 의견은 도구 결과가 아니다.

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| DEP-001 | MEDIUM | NOT_VERIFIED | P2 | querydsl 5.1.0 (com.querydsl) |
| DEP-002 | LOW | CONFIRMED | P3 | 쓰지 않는 xstream 이 api 의존성으로 노출된다 |
| DEP-003 | INFO | NOT_VERIFIED | P1 | 의존성 취약점 자동 검사를 실행하지 못했다 |

## 상세

### DEP-001 querydsl 5.1.0 (com.querydsl)

| 항목 | 내용 |
|---|---|
| 분류 | DEPENDENCY |
| 위험도 | MEDIUM |
| 검증 상태 | NOT_VERIFIED |
| 대상 모듈 | backend |
| 파일 경로 | backend/gradle/libs.versions.toml |
| 클래스 / 메서드 | querydsl = 5.1.0 |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 이 계열에는 정렬 식에 사용자 입력이 들어갈 때의 HQL 주입 권고(CVE-2024-49203)가 알려져 있고 com.querydsl 쪽은 수정판이 나오지 않은 것으로 기억한다. 이번 검수에서는 취약점 데이터베이스를 조회하지 않아 버전 · 점수를 확인하지 못했다. 이 프로젝트는 정렬 컬럼을 서버가 고정하므로 해당 조건에 걸리는 코드는 찾지 못했다. |
| 발생 원인 | - |
| 발생 조건 | 정렬 식에 사용자 입력을 넣는 코드가 생기는 경우. |
| 영향 범위 | 현재 코드 기준 낮음. |
| 검증 방법 / 결과 | 정렬 사용처 검색. CVE 내용은 미검증. |
| 개선 방안 | 공식 권고 확인 후 유지보수되는 계열(OpenFeign querydsl)로 이전 검토. |
| 수정 난이도 | MEDIUM |
| 수정 우선순위 | P2 |
| 관련 문제 | DEP-003 |

### DEP-002 쓰지 않는 xstream 이 api 의존성으로 노출된다

| 항목 | 내용 |
|---|---|
| 분류 | DEPENDENCY |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-core |
| 파일 경로 | backend/varsql-core/build.gradle (45) |
| 클래스 / 메서드 | api libs.xstream |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | main 소스에 `com.thoughtworks` 참조가 없다. 역직렬화 취약점 이력이 많은 라이브러리다. |
| 발생 원인 | 과거 사용 흔적. |
| 발생 조건 | - |
| 영향 범위 | 불필요한 공격 표면. |
| 검증 방법 / 결과 | 참조 검색. |
| 개선 방안 | 의존성 제거 후 빌드 · 테스트. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### DEP-003 의존성 취약점 자동 검사를 실행하지 못했다

| 항목 | 내용 |
|---|---|
| 분류 | DEPENDENCY |
| 위험도 | INFO |
| 검증 상태 | NOT_VERIFIED |
| 대상 모듈 | backend / frontend |
| 파일 경로 | backend/gradle/libs.versions.toml, frontend/pnpm-lock.yaml, backend/libs/*.jar |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | OWASP Dependency-Check, OSV-Scanner, Trivy, Gitleaks, Semgrep 이 설치되어 있지 않다. `pnpm audit` 은 패키지 목록을 외부 레지스트리로 보내므로 승인 없이 실행하지 않았다. 로컬 jar(daracl-common 2.0.2, daracl-sql-formatter 0.0.2, daracl-sql-parser 0.0.7)는 소스가 없어 내부를 검토하지 못했다. |
| 발생 원인 | - |
| 발생 조건 | - |
| 영향 범위 | 직접 / 전이 의존성의 알려진 취약점 여부를 알 수 없다. |
| 검증 방법 / 결과 | 미실행. |
| 개선 방안 | 도구 설치 또는 외부 조회 승인 후 재검사. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P1 |
| 관련 문제 | DEP-001 |
