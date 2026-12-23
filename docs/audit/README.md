# VarSQL 소스 보안 · 품질 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

작업지시서(프로젝트 전체 소스 코드 보안 및 품질 정밀 검수)에 따른 결과 문서다. 운영 소스는 고치지 않았다.

## 이 검수의 한계(먼저 읽을 것)

- **전수 정독이 아니다.** 운영 Java 855 개 파일 중 직접 읽은 것은 약 40 개(인증 · 인가 · 업로드 · SQL 실행 · AI · 설정)이고, 나머지는 위험 패턴 검색으로만 봤다. 범위는 [13-audit-coverage.md](13-audit-coverage.md).
- **동적 재현을 하지 않았다.** 문제는 코드 추적으로 확인했다(예외: 업로드 경로 정규화 함수 실행, 기존 테스트 실행). "CONFIRMED" 는 "코드에 그렇게 되어 있음"을 뜻하고, 실제 공격 성립까지 시험했다는 뜻이 아니다.
- **자동 검사 도구를 쓰지 못했다.** Semgrep, Gitleaks, Dependency-Check, OSV-Scanner, Trivy, SpotBugs, ZAP 이 설치되어 있지 않고, 외부로 정보를 보내는 검사(pnpm audit, CVE 조회)는 승인 없이 실행하지 않았다.
- 문제가 발견되지 않은 영역이 안전하다는 뜻은 아니다.

## 문서

| 문서 | 내용 |
|---|---|
| [00-summary.md](00-summary.md) | 결과 요약, 위험도별 수, 우선 조치 |
| [01-project-analysis.md](01-project-analysis.md) | 구조, 기술, 요청 흐름 |
| [02-security-audit.md](02-security-audit.md) | 보안 |
| [03-bug-audit.md](03-bug-audit.md) | 프로그램 오류 |
| [04-backend-audit.md](04-backend-audit.md) | 백엔드 품질 |
| [05-frontend-audit.md](05-frontend-audit.md) | 프런트엔드 |
| [06-database-audit.md](06-database-audit.md) | DB · 트랜잭션 |
| [07-performance-audit.md](07-performance-audit.md) | 성능 · 자원 |
| [08-dependency-audit.md](08-dependency-audit.md) | 의존성 |
| [09-architecture-audit.md](09-architecture-audit.md) | 구조 |
| [10-environment-audit.md](10-environment-audit.md) | 설정 · 배포 |
| [11-test-result.md](11-test-result.md) | 빌드 · 테스트 결과 |
| [12-improvement-plan.md](12-improvement-plan.md) | 개선 계획 |
| [13-audit-coverage.md](13-audit-coverage.md) | 검사 범위와 미검증 영역 |
| [14-final-report.md](14-final-report.md) | 최종 판단 |
| [issues.json](issues.json) | 문제 전체(기준 데이터) |
