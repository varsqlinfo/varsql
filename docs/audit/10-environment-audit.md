# 설정 · 배포 검수

> 검수일 2026-12-22 · 기준 커밋 b4985fa3 + 작업 트리(미커밋 변경 포함) · 문제 상세는 [issues.json](issues.json) 이 기준이다.

| 항목 | 결과 |
|---|---|
| Actuator, Swagger, H2 콘솔 | 설정 / 의존성에 없음 |
| 프로필 분리 | 없음(application.properties 하나 + 설치 경로의 설정 파일) |
| 요청 크기 | 무제한 — SEC-002 |
| 보안 헤더 / 쿠키 | SEC-012 |
| 로그 | SEC-007, ENV-002, DB-002 |
| 컨테이너 | ENV-001 |
| CI / CD, 리버스 프록시, 백업 · 복구 절차 | 저장소에 없음 — 미검증 |

## 목록

| ID | 위험도 | 검증 | 우선순위 | 제목 |
|---|---|---|---|---|
| ENV-001 | LOW | CONFIRMED | P3 | Docker 이미지가 root 로 실행되고 태그가 고정되어 있지 않다 |
| ENV-002 | LOW | CONFIRMED | P3 | 로그 전체 용량 상한이 없다 |

## 상세

### ENV-001 Docker 이미지가 root 로 실행되고 태그가 고정되어 있지 않다

| 항목 | 내용 |
|---|---|
| 분류 | ENVIRONMENT |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | root |
| 파일 경로 | Dockerfile |
| 클래스 / 메서드 | - |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 실행 단계에 `USER` 가 없어 Tomcat 이 root 로 돈다. 기반 이미지는 이동 태그(`node:22-alpine`, `tomcat:10.1-jdk21-temurin`)이고, 빌드는 `-x test` 로 테스트를 건너뛴다. `COPY . /build` 로 저장소 전체를 빌드 단계에 넣는다(.dockerignore 는 있음). |
| 발생 원인 | - |
| 발생 조건 | 컨테이너 운영. |
| 영향 범위 | 컨테이너 탈출 시 피해 확대, 빌드 재현성 저하. |
| 검증 방법 / 결과 | Dockerfile 확인. 이미지 빌드는 하지 않았다. |
| 개선 방안 | 전용 사용자로 실행, 이미지 다이제스트 고정, 기본 webapps 제거 확인. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | - |

### ENV-002 로그 전체 용량 상한이 없다

| 항목 | 내용 |
|---|---|
| 분류 | ENVIRONMENT |
| 위험도 | LOW |
| 검증 상태 | CONFIRMED |
| 대상 모듈 | varsql-web |
| 파일 경로 | backend/varsql-web/src/main/resources/logback.xml |
| 클래스 / 메서드 | maxHistory=30, maxFileSize=30MB, totalSizeCap 없음 |
| 관련 API | - |
| 관련 테이블 | - |
| 문제 내용 | 일자 + 크기 분할에 보관 30 일이지만 총량 상한이 없어, debug 기본 수준과 겹치면 하루 로그가 매우 커질 수 있다. |
| 발생 원인 | - |
| 발생 조건 | 사용량이 많은 운영. |
| 영향 범위 | 디스크 고갈. |
| 검증 방법 / 결과 | 설정 확인. |
| 개선 방안 | `totalSizeCap` 추가, 운영 기본 수준 info. |
| 수정 난이도 | LOW |
| 수정 우선순위 | P3 |
| 관련 문제 | SEC-007 |
