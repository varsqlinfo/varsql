# 성능 · 자원 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

부하 시험과 프로파일링은 하지 않았다. 코드에서 본 것:

- 대상 DB 접속은 풀(HikariCP / DBCP2)을 쓰고, SQL 실행 경로는 try / finally 로 반환한다(읽은 범위).
- 조회 건수는 `setMaxRows` 로 제한한다. 실행 시간 제한은 일부 경로(실행 계획, 유틸)에만 보인다.
- 템플릿 실행은 전용 스레드 풀(2~4, 제한 큐) + 시간 제한이 있다.
- 비동기 로그 / WebSocket 은 전용 실행기를 쓴다.

관련: BUG-001(스레드 누수), SEC-002(크기 무제한), DB-001(인덱스), ENV-002(로그 용량).

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| PERF-001 | LOW | NOT_VERIFIED | P3 | 목록 API 의 페이지 크기 상한 |

## 상세

### PERF-001 목록 API 의 페이지 크기 상한

| 항목 | 내용 |
|---|---|
| 분류 | PERFORMANCE |
| 위험도 | LOW |
| 검증 상태 | NOT_VERIFIED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/java/com/varsql/web/util/VarsqlUtils.java (197-208) |
| 클래스 / 메서드 | convertSearchInfoToPage |
| 관련 API | 목록 API 전반 |
| 관련 테이블 | - |
| 문제 내용 | `PageRequest.of(page - 1, pageSize)` 에 요청 값을 그대로 넣는다. `SearchParameter`(외부 jar)가 상한을 두는지 확인하지 못했다. 정렬 컬럼은 서버가 고정한다(확인). |
| 발생 원인 | - |
| 발생 조건 | - |
| 영향 범위 | 상한이 없다면 큰 pageSize 로 메모리 사용 증가. |
| 검증 방법 / 결과 | 미검증(jar 내부). |
| 개선 방안 | 서버에서 pageSize 상한(예: 1000) 적용. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |
