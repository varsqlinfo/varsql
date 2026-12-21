# 01. 현재 아키텍처 (AS-IS)

> 기준: `master` @ `db109343` (2026-12-19 분석). 실제 소스에서 확인한 내용만 기록한다. 확인하지 못한 항목은 "추가 분석 필요"로 표시한다.

## 1. 빌드 구성

| 항목 | 현재 값 | 위치 |
| --- | --- | --- |
| Gradle Wrapper | 7.3.3 | `gradle/wrapper/gradle-wrapper.properties` |
| Spring Boot | 2.6.6 | `build.gradle` `springBootVersion` |
| Spring Security | 5.6.2 (`WebSecurityConfigurerAdapter` 사용) | `build.gradle`, `SecurityConfigurer.java` |
| Java | 17 (source/target) | `build.gradle` `subprojects` |
| QueryDSL | 5.0.0 (javax 계열 `jpa` classifier) | `build.gradle` |
| MyBatis | mybatis 3.5.5 / mybatis-spring 2.0.5 (Boot starter 미사용) | `build.gradle` |
| MapStruct | 1.4.2.Final | `build.gradle` |
| Connection Pool | HikariCP 3.4.1, commons-dbcp2 2.9.0 (둘 다 사용) | `varsql-core/.../connection/pool` |
| 화면 | JSP + Apache Tiles 3.0.7 + JSTL | `varsql-web/src/main/webapp/WEB-INF` |
| 내장 DB | H2 2.1.214 (애플리케이션 메타 DB) | `build.gradle` |
| 로컬 jar | `libs/vartech-common-1.2.18.jar` (flatDir) | `libs/` |
| 사내 라이브러리 | `com.varsql:varsql-token-converter:0.0.3` | `build.gradle` |
| 버전 | `varsqlVersion = 1.3.35` | `build.gradle` |

`settings.gradle`: `include 'varsql-core', 'varsql-web'`.

- 모든 subproject에 `war`, `org.springframework.boot` 플러그인이 일괄 적용되어 있고 `bootJar`/`bootWar`는 비활성화되어 있다. 배포 산출물은 일반 `war`이다.
- `varsql-core`는 `jar`(core jar)와 `fatJar` 태스크를 가진다.
- `varsql-web`은 `src/main/generated`에 QueryDSL Q클래스와 MapStruct 구현을 생성한다.
- 공통 의존성이 루트 `subprojects` 블록에 몰려 있어 **core도 web/security/tiles/jsp 의존성을 모두 받는다**(의존 관계 개선 대상).

## 2. 모듈 구조

```
varsql (root)
├─ varsql-core   : DB 연결, SQL 파싱/실행, 메타데이터, DDL, Export/Import, 설정, 암호화
│   └─ com.varsql.core.*, com.varsql.db.ext.{cubrid,h2,mariadb,mysql,oracle,other,postgresql,sqlserver,sybase,tibero}
└─ varsql-web    : Spring Boot 애플리케이션, Controller(JSP 반환 + JSON), 서비스, JPA Entity/Repository, Security, WebSocket, Quartz
    └─ com.varsql.web.{app,common,configuration,dto,model,repository,security,...}
```

### varsql-core 주요 패키지

| 패키지 | 역할 |
| --- | --- |
| `core.connection`, `connection.pool` | `ConnectionFactory`, Hikari/DBCP2 풀 (`ConnectionHIKARI`, `ConnectionDBCP2`) |
| `core.db.datasource` | `SingleConnectionDataSource`, `SingleDriverDataSource` |
| `core.db.meta`, `db.meta.handler`, `db.meta.column` | DB별 메타데이터 조회 |
| `core.db.mybatis` | 대상 DB 메타 조회용 MyBatis `SQLManager` (DB별 XML) |
| `core.db.ddl`, `ddl.conversion`, `ddl.script` | DDL 생성/변환 |
| `core.sql.builder` | `SqlSourceBuilder` SQL 분리·파라미터 파싱 |
| `core.sql.executor`, `executor.handler` | `SelectExecutor`, `UpdateExecutor`, `FileImportExecutor` |
| `core.sql.format` | SQL 포맷 |
| `core.data.writer`, `data.importdata` | 데이터 Export/Import |
| `core.task.*` | SQL Task, 데이터 이관(transfer) |
| `core.changeset` | 애플리케이션 메타 DB 스키마 버전 관리 (`config/db/changeset/h2/varsql_0~3.xml`) |
| `core.auth` | `AuthorityTypeImpl` (GUEST/USER/MANAGER/ADMIN/SYSTEM) |
| `core.crypto` | DB 비밀번호 암호화 |
| `db.ext.*` | DB 벤더별 확장(10종) |

### varsql-web 주요 패키지

| 패키지 | 역할 |
| --- | --- |
| `app.admin` | 관리자: DB 접속정보, 드라이버, 매니저, 에러로그 |
| `app.manager` | 매니저: 사용자, DB 그룹, 게시판, 용어집, 통계, 백업, 스케줄러, Task |
| `app.database` | SQL 작업 화면: 메타, SQL 실행, SQL 파일, Export/Import, 환경설정, 유틸 |
| `app.user` | 사용자 메인, 쪽지, 환경설정, 게시판 |
| `app.guest`, `app.setup`, `app.plugin`, `app.websocket` | 게스트, 초기 설치, 플러그인(용어/이력 검색), 웹소켓 |
| `common.controller` | 로그인, 에러, 다운로드, 파일 업로드, i18n, 진행정보, SSO |
| `configuration` | Security, JPA, DB, Tiles, MVC, Cache, Mail, Async, Quartz, WebSocket |
| `model.entity.*`, `repository` | JPA Entity / Repository (QueryDSL, Envers) |

## 3. 런타임 구성

- 진입점: `com.varsql.web.VarsqlApplication` (`@SpringBootApplication`).
- `application.properties`: `server.port=12345`, multipart 무제한, `server.servlet.register-default-servlet=true`.
- 컨텍스트 경로: `/varsql` (`varsql-web/build.gradle` `def_project.context`, Docker에서 `varsql.war`).
- 인증: Spring Security Form Login(`/login`), Remember-Me(영속 토큰), Cookie CSRF(HttpOnly), 세션 `IF_REQUIRED`, SSO 컨트롤러(`/sso`).
- WebSocket: STOMP + SockJS (`WebSocketBrokerConfig`, `WebSocketSecurityConfig`).
- 스케줄러: Quartz (`QuartzConfig`), Spring Batch 의존성 포함.
- 캐시: Caffeine (`CacheConfigurer`).

## 4. 배포 (Docker)

`Dockerfile`: `gradle:7.3.3-jdk11` 빌드 → `tomcat:9-jdk11` 에 `varsql-docker.war` 를 `varsql.war` 로 배포. **빌드는 Java 17 설정인데 이미지가 JDK 11**이라 불일치가 있다(현재 Docker 빌드 동작 여부 추가 확인 필요).

## 5. Jakarta 전환 영향 요약

| javax 패키지 | import 수 |
| --- | --- |
| `javax.persistence` | 353 |
| `javax.servlet` | 212 |
| `javax.validation` | 75 |
| `javax.annotation` | 60 |
| `javax.sql` | 9 (JDK 표준, 변경 불필요) |
| `javax.xml` | 5 (JDK 표준, 변경 불필요) |
| `javax.transaction` | 5 |
| `javax.mail` | 1 |

**외부 jar 영향**: `libs/vartech-common-1.2.18.jar` 의 `com/vartech/common/utils/CommUtils.class`, `HttpUtils.class` 가 `javax/servlet` 을 참조한다. Spring Boot 3 전환 시 이 라이브러리의 Jakarta 버전이 필요하다(소스 위치 확인 필요). `varsql-token-converter` 도 동일하게 확인 필요.

## 6. 기존 테스트

- `varsql-core/src/test`: 23개 (포맷, DDL 템플릿, SQL 빌더, 파라미터 매핑, 설정, 암호화 등)
- `varsql-web/src/test`: 15개 (Repository JPA 테스트, setup 컨트롤러/서비스)
- 실행 결과는 2단계 시작 시 baseline 으로 기록한다(아직 미실행).
