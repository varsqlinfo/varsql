# 08. Spring Boot 3.5 / Java 21 전환 기록 (브랜치 `migration/boot3`)

master(Boot 2.6 + JSP)는 기준 소스로 그대로 둔다. 이 문서는 전환 브랜치에서 바꾼 내용, 이유, 검증 결과, 남은 과제를 기록한다.

## 1. 결과 요약

| 항목 | 이전 | 이후 |
|---|---|---|
| Java | 17 | 21 (Gradle toolchain) |
| Gradle | 7.3.3 | 8.14.4 |
| Spring Boot | 2.6.6 | 3.5.16 |
| Spring Security | 5.6 (WebSecurityConfigurerAdapter) | 6.5 (SecurityFilterChain) |
| Hibernate | 5.6 | 6.6 (Boot 관리) |
| QueryDSL | 5.0.0 | 5.1.0 (`jakarta` classifier) |
| mybatis-spring | 2.0.5 | 3.0.4 (mybatis 3.5.19, varhub 와 동일) |
| MapStruct | 1.4.2 | 1.6.3 |
| Servlet | javax 4 | jakarta 6 (Tomcat 10.1) |
| H2(메타 DB) | 2.1.214 | 2.5.252 (BOM 버전 대신 카탈로그 버전 고정, 기존 DB 는 이전 필요 — 아래 3.1) |
| 공통 라이브러리 | vartech-common 1.2.18 (javax, Transformer 변환) | daracl-common 2.0.2 (jakarta, varhub 와 동일) |
| JDOM | jdom 1 (`org.jdom`) | jdom2 2.0.6.1 (`org.jdom2`) |
| 응답 형식 | `{resultCode, message, item, list, page, customMap}` | `{header, body}` (아래 2.9) |

검증
- `./gradlew clean test` : varsql-core 28/28, varsql-web 35/35 통과 (JDK 21, 응답 형식 테스트 6건, REST API 통합 테스트 11건 추가)
- `./gradlew :varsql-web:bootWar` : `varsql2.0.0.war`, `varsql-docker.war` 생성
- 실행 war 기동(`java -jar`, 별도 설치 경로): Tomcat 10.1, context path `/varsql` 확인
  - 비로그인 HTML 요청 → 기존과 같이 `VarsqlBasicAuthenticationEntryPoint` 가 `/error/invalidToken` 으로 forward. JSP 를 렌더링하지 않으므로 현재 404 (3.2). 이전 기록의 "302 /login" 은 잘못된 기록이라 바로잡는다.
  - 비로그인 ajax 요청 → `header.resultCode 401` JSON
  - CSRF 토큰 없는 ajax POST → 거부
  - 정적 리소스 `/webstatic/**` → 200

## 2. 변경 내용

### 2.1 빌드
- 루트 `build.gradle` 재작성: BOM(`spring-boot-dependencies`) 기반 버전 관리, `-parameters` 컴파일 옵션, Java 21 toolchain.
- QueryDSL Q 클래스: `src/main/generated` 별도 sourceSet 방식을 버리고 표준 annotationProcessor 출력(`build/generated/sources/annotationProcessor`)을 사용.
  - master 에서는 `clean` 없이 빌드하면 `compileGeneratedJava` 가 1677개 오류로 실패하던 문제가 있었다(generated sourceSet 에 querydsl 클래스패스 없음).
- Tiles, JSP 관련 의존성 제거. `bootWar` 하나만 산출(plain war 비활성).
- `commons-beanutils` 1.11.0 명시 추가 (이전에는 전이 의존성으로 들어옴).

### 2.2 공통 라이브러리 (vartech-common → daracl-common)
- varhub backend 와 같은 방식으로 교체했다. `libs/daracl-common-2.0.2.jar` (jakarta 기반) 를 쓰고 `vartech-common-1.2.18.jar` 와 Eclipse Transformer 변환 작업(`transformJakartaLibs`, `libs/jakarta`)은 제거했다.
- 패키지 `com.vartech.common` → `com.daracl.common`. 이름 변경: `VartechUtils`→`DaraclUtils`, `VartechReflectionUtils`→`DaraclReflectionUtils`, `VartechSeed`→`DaraclSeed`, `RequestResultCode`→`ResultStatusCode`(같은 코드값), `PagingInfo`→`Pagination`.
- 빠진 API 대체
  - `StringUtils.isNumber` → commons-lang3 `NumberUtils.isCreatable` (varhub 와 동일)
  - `CommUtils.isIE/isChrome/...` → `com.varsql.web.util.BrowserUtils` (같은 판별식)
  - `SearchParameter.getPageNo/getCountPerPage` → `getPage/getPageSize`
- 요청 파라미터 이름이 daracl 기준으로 바뀌었다: `pageNo`→`page`, `countPerPage`→`pageSize`, `searchVal`→`searchValue`. React 화면은 새 이름을 쓴다. `HttpParamConstants.SEARCHVAL` 도 `searchValue` 로 바꾸고, SQL 파일 검색은 두 이름을 모두 받는다.
- taglib URI(`http://varsql.vartech.com/...`)는 식별자일 뿐이라 그대로 둔다.
- (처음에는) `varsql-token-converter-0.0.3`, druid, 기존 SQL formatter 를 유지했다. 2026-12-20 에 daracl-sql-parser/formatter 로 바꿨다(아래 "SQL 엔진 / 템플릿 교체").
### 2.3 javax → jakarta
- `persistence`, `servlet`, `validation`, `transaction`, `mail`, `xml.bind`, `annotation(PostConstruct/PreDestroy/Resource)` 만 변환 (202개 파일).
- `javax.sql`, `javax.xml.stream` 은 JDK 표준이라 유지.
- 문자열 속성도 변환: `jakarta.servlet.error.status_code`, `jakarta.persistence.validation.mode`.

### 2.4 Spring Security 6
- `SecurityConfigurer` → `SecurityFilterChain` 빈. URL 권한 규칙, CSRF(쿠키 `varsql_ct`, ajax 헤더 요청만 검사), 세션 고정(newSession), remember-me, GET 로그아웃, SSO 필터, 초기 설정 모드(AppInitFilter)를 그대로 옮김.
- Security 6 의 기본값 변경을 명시적으로 이전 동작에 맞춤:
  - FORWARD/ERROR/INCLUDE/ASYNC 디스패치는 재인가하지 않음 (`/invalidLogin` forward 등)
  - CSRF 토큰 마스킹(Xor) 미사용, 지연 로딩 해제
- `@EnableGlobalMethodSecurity` → `@EnableMethodSecurity`.
- 요청 매처: `AntPathRequestMatcher`(6.5 폐기 예정) → `PathPatternRequestMatcher`. 중간 `**` 패턴(`/**/favicon.ico`)은 정규식 매처로 변환 (`SpringUtils`).
- WebSocket: `AbstractSecurityWebSocketMessageBrokerConfigurer` → `@EnableWebSocketSecurity` + `AuthorizationManager`. 기존 `sameOriginDisabled=true` 와 같게 STOMP CSRF 인터셉터를 no-op 으로 대체.

### 2.5 Spring MVC / Boot
- `CommonsMultipartResolver` 제거 → `StandardServletMultipartResolver` + `MultipartConfigElement` (기존 varsql 설정의 업로드 크기 값 사용).
- **제거된 속성 키 수정 (중요)**: `spring.datasource.initialization-mode=never` 는 Boot 3 에서 무시되어 `data.sql`(관리자 계정 insert)이 메타 DB 에 실행될 수 있었다 → `spring.sql.init.mode=never`.
  `server.tomcat.max-http-post-size` → `server.tomcat.max-http-form-post-size`.
- 없는 정적 리소스가 `NoResourceFoundException`(Spring 6.1+)으로 바뀌어 500 처리 → 오류 뷰 forward 가 무한 재귀(StackOverflowError)하던 문제 수정: 404 로 처리하고 오류 페이지 forward 에 재귀 방지 추가.

### 2.6 Hibernate 6
| 문제 | 조치 | 데이터 영향 |
|---|---|---|
| `GenerationType.AUTO` 기본 시퀀스가 `hibernate_sequence`(증가 1) → `<테이블>_SEQ`(증가 50) | Glossary/DBConnHist/UserLogHist 에 `@SequenceGenerator(hibernate_sequence, allocationSize=1)` 명시 | 없음 (기존 시퀀스 그대로 사용) |
| dialect 클래스 이름 변경(Oracle12c, PostgreSQL10, CUBRID 등) | `HibernateDialectNames` 로 기존 외부 설정값 자동 변환, CUBRID 는 `hibernate-community-dialects` | 없음 (사용자 설정 파일 수정 불필요) |
| `@OneToMany(mappedBy)` 의 `@NotFound` 오류 | 제거 (Hibernate 5 에서도 효과 없던 설정) | 없음 |
| `@Where` 폐기 예정 | `@SQLRestriction` (동일 의미) | 없음 |
| JPQL 에 컬럼명(`DEL_YN`), converter boolean 속성과 문자열 `'Y'/'N'` 비교 | 속성명 + `true/false` (converter 가 'Y'/'N' 으로 변환) | 없음 (저장 값 동일) |
| 파생 쿼리 파라미터 타입 불일치(String ↔ long) 3건 | 필드 타입에 맞춤 (호출처 없음) | 없음 |

### 2.7 테스트 환경 (사용자 데이터 보호)
- 기존 테스트는 사용자 설치 경로(`~/.varsql`)의 실제 메타 DB 와 개발 경로(`C:\zzz\aavarsql`)를 사용했고, 일부 테스트는 save/delete 를 커밋했다.
- Gradle 테스트는 `build/test-varsql-home` 을 매번 새로 만들어 사용한다 (H2 파일 DB, 스키마는 기존 changeset 이 생성).
  `BaseTestCase` 는 Gradle 이 준 경로가 있으면 그것을 쓴다 (IDE 단독 실행은 기존 경로).
- JPA 테스트는 `@Transactional` 로 롤백. 개발 DB 의 특정 데이터(드라이버 "004", 연결 "000001")에 의존하던 테스트는 `TestDataFactory` 로 선행 데이터를 직접 만든다.
- 테스트 설정에 운영과 같은 auditing / PasswordEncoder / ApplicationContextProvider / (메시지 버리는) SimpMessagingTemplate 등록.
- 테스트 실행 전후 `~/.varsql/varsql.mv.db` 수정 시각 변화 없음 확인.


### 2.8 빌드 라이브러리 관리 (varhub 방식)
- `gradle/libs.versions.toml` 버전 카탈로그 도입. 플러그인(`alias(libs.plugins...)`), 의존성(`libs.*`), QueryDSL jakarta classifier(`variantOf`)를 카탈로그로 관리한다. 버전은 varhub 와 맞췄다 (poi 5.4.1, lombok 1.18.38, mybatis 3.5.19, guava 33.4.0-jre, commons-* 최신 등).
- varsql 에만 있는 항목(H2 등)은 카탈로그에 주석과 함께 둔다. token-converter, druid, handlebars 는 2026-12-20 에 뺐다(antlr4-runtime 4.13.2, commons-jexl3 3.7.0 추가).
- Boot BOM(`io.spring.dependency-management`)은 카탈로그 버전보다 우선한다. 이 때문에 H2 가 카탈로그 값 대신 BOM 값(2.3.232)으로 war 에 들어가 있었다. 루트 `build.gradle` 의 `dependencyManagement.dependencies` 에 H2 를 카탈로그 버전으로 고정했다. 그 밖의 BOM 대체는 같은 계열의 소폭 상향(jaxb 4.0.5→4.0.9, commons-io 2.18.0, commons-codec 1.18.0)이라 그대로 둔다.
- `libs/*.jar` 는 `flatDir` + `fileTree` 로 참조. `jdom` → `jdom2`, JAXB runtime 4 추가.
- 루트에 `lombok.config`(생성자에 `@Qualifier` 복사), `gradle.properties`(JDK 21 경로) 추가.
  - `gradle.properties` 의 `org.gradle.java.home` 은 이 PC 경로(`C:/00.tool/java/jdk-21.0.2`)다. 다른 환경에서는 수정하거나 지우고 JAVA_HOME 을 21 로 맞춘다.
  - lombok.config 적용으로 `@Qualifier` 가 실제로 동작하게 되면서, 조건부 빈인 `varsqlScheduler` 를 지정하던 `SchedulerMgmtServiceImpl` 은 스케줄 비활성 시 기동 실패가 생겼다. 이전과 같이 타입 주입으로 되돌렸다 (주석 참고).

### 2.9 응답 형식 (ResponseResult → {header, body})
- daracl `ResponseResult` 는 불변 객체다. varhub `AppUtils` 와 같은 도우미를 `VarsqlUtils` 에 두었다: `getResponseResult`(목록+페이징), `getResponseResultItemOne`, `getResponseResultItemList`, `failResult`, `notFoundResult`, `getResponseResultValidItem`, `writeJson`.
- 형식
  - `header`: `status`(기본 200), `resultCode`(숫자, 기본 200), `messageCode`, `resultMessage`, `requestId`
  - `body`: `{item, metadata}` 또는 `{list, pagination{page,pageSize,totalCount,totalPages}, metadata}`
- 기존 필드 대응: `resultCode`/`message`/`messageCode`/`status` → `header.*`(`message` → `resultMessage`), `item` → `body.item`, `list` → `body.list`, `page` → `body.pagination`, `customMap` → `body.metadata`.
- 결과 구분은 기존처럼 `resultCode` 로 한다 (실패도 HTTP 200). 예외 처리(`GlobalExceptionHandler`)와 인증 실패 응답도 같은 형식이다.
- 한 응답에 item 과 list 를 함께 넣던 곳은 metadata 로 합쳤다: 사용자 상세(`body.item` 사용자, `body.metadata.dbConnList`, `body.metadata.dbGroup`).
- SQL 실행 오류: `header.resultCode`/`resultMessage` + `body.item`(오류 SQL) + `body.metadata.errorLine`.
- 기존 JSP 화면 JS 는 이전 필드를 읽으므로 이 브랜치에서는 동작하지 않는다 (3.2, React 로 대체).
- 형식은 `VarsqlUtilsResponseTest` 로 고정했다.

### 2.10 REST API (React 화면용, varhub 방식)
공통 기반
- `/api/**` 는 JSON 요청으로 본다 (`VarsqlUtils.isApiRequest`, `isAjaxRequest` 가 함께 판단). 인증 실패 / 권한 없음 / 예외는 `{header, body}` JSON 으로 응답한다.
- 권한: `/api/admin/**` ADMIN, `/api/manager/**` ADMIN·MANAGER, `/api/user/**`·`/api/databases/**` ADMIN·MANAGER·USER, `/api/guest/**` GUEST (기존 화면 경로와 같은 기준).
- CSRF: 기존 ajax 요청 전체 + `/api/**` 의 상태 변경 요청(GET/HEAD/OPTIONS/TRACE 제외). 쿠키 `varsql_ct` 를 `httpOnly(false)` 로 바꿔 SPA 가 읽어 헤더로 보낸다 (varhub 와 같은 double submit).
- 로그인 `POST /login_check`(form `vsql_login_id`, `vsql_login_password`, 헤더 `X-Requested-With: XMLHttpRequest`)
  - 성공: `body.item` = `LoginUserInfo`(viewid, uid, fullname, email, locale, topAuthority, mainPage, roles)
  - 실패: HTTP 401, `header.resultCode` LOGIN_INVALID(차단 사용자는 FORBIDDEN), `messageCode` `msg.login.fail`. 아이디 존재 여부를 드러내지 않도록 실패 사유는 구분하지 않는다.
  - 로그아웃 `GET /logout`(같은 헤더): `ResponseResult.ok()`. 화면 요청(헤더 없음)은 기존과 같이 이동한다.
- `GET /api/auth/me`: 현재 로그인 사용자 (`AuthApiController`)

SQL 작업 공간 (D01~D11, 서비스 로직은 그대로)

| 기존 | REST |
|---|---|
| `GET /user/main` (화면: dblist, conTabInfo) | `GET /api/user/connections`, `GET /api/user/connection-tabs` |
| `POST /user/connectionInfo` | `GET /api/user/connections` (`conuid`, `type`, `name`) |
| `POST /user/searchUserList` | `GET /api/user/users` |
| `GET /database/main?conuid=` (화면) | `GET /api/databases/{conuid}/workspace` (권한 검사, 접속 이력, vname, limitSelectRow, maxExportCount, screenConfigInfo, screenSetting) |
| `POST /database/serviceMenu` | `GET /api/databases/{conuid}/service-menu` |
| `POST /database/dbObjectList` | `GET /api/databases/{conuid}/objects` |
| `POST /database/dbObjectMetadataList` | `GET /api/databases/{conuid}/objects/metadata` |
| `POST /database/createDDL` | `GET /api/databases/{conuid}/objects/ddl` |
| `POST /database/dbInfo` | `GET /api/databases/{conuid}/info` |
| `POST /database/connTabInfo` | `PUT /api/databases/{conuid}/tab` |
| `POST /database/reqCancel` | `POST /api/databases/{conuid}/requests/cancel` |
| `POST /sql/base/execute` | `POST /api/databases/{conuid}/sql/execute` |
| `POST /sql/base/format` | `POST /api/databases/{conuid}/sql/format` |
| `POST /sql/base/dataExport` | `POST /api/databases/{conuid}/sql/export` |
| `POST /sql/base/gridDownload` | `POST /api/databases/{conuid}/sql/grid-download` |
| `POST /sql/base/requestCancel` | `POST /api/databases/{conuid}/sql/cancel` |
| `POST /sql/file/sqlList` | `GET /api/databases/{conuid}/sql-files` |
| `POST /sql/file/saveSql` | `POST /api/databases/{conuid}/sql-files` (mode 유지) |
| `POST /sql/file/saveAllSql` | `POST /api/databases/{conuid}/sql-files/save-all` |
| `POST /sql/file/sqlFileTab` | `GET /api/databases/{conuid}/sql-files/tabs` |
| `POST /sql/file/sqlFileDetailInfo` | `GET /api/databases/{conuid}/sql-files/{sqlId}` |
| `POST /sql/file/delSqlSaveInfo` | `DELETE /api/databases/{conuid}/sql-files/{sqlId}` |

- `conuid` 는 경로 변수다. `DatabaseAuthInterceptor` 가 경로 변수를 먼저 읽어 로그인 사용자의 DB 인지 검사한다. 데이터 바인딩은 같은 이름의 요청 파라미터를 경로 변수보다 우선하므로, 경로와 다른 `conuid` 파라미터가 오면 거부한다.
- 이전에는 interceptor 대상이 아니던 sql 파일 API 도 `/api/databases/**` 아래로 옮기면서 conuid 검사를 받는다.
- 요청 값은 기존 DTO 그대로 query / form 파라미터로 받는다 (`SqlExecuteDTO.setConuid`, `setSqlParam(String)` 등 setter 동작 유지). PUT/DELETE form 본문은 Boot `FormContentFilter` 가 처리한다.
- 사용자 화면 설정(`screenSetting`)은 저장된 JSON 문자열을 JSON 으로 파싱해 내려준다.
- 위 표의 기존 URL 은 REST 로 옮겨 이 브랜치에서는 없어졌다 (화면은 React 로 대체, master 는 그대로).

나머지 컨트롤러 (전체 목록: [09-REST-API.md](09-REST-API.md))
- 데이터를 주고받던 컨트롤러는 모두 `/api/**` 로 옮겼다: SQL 작업 공간의 환경설정·내보내기·유틸·소스 생성·파일 가져오기·플러그인·게시판, 사용자 설정·쪽지·QnA·파일·SQL 파일, 매니저(DB 그룹, 사용자, 용어, QnA 답변, 통계, 백업, 작업, 스케줄, 게시판), 관리자(DB 접속, 드라이버, 매니저 지정, 오류 로그, 환경 정보), guest QnA, 가입, 비밀번호 찾기, 설치, 파일 업로드·다운로드, 진행 정보.
- 화면 모델에 값을 넣던 매핑은 조회 API 로 바꿨다 (예: 관리자 DB 화면의 `jdbcUrlFormat` → `GET /api/admin/jdbc-url-formats`, 설치 화면 → `GET /api/setup`). 모델을 채우던 서비스 메서드는 그대로 쓰고 결과 map 을 `body.item` 으로 내려준다.
- 화면만 그리던 컨트롤러(`DatabaseMenuController`, `DatabaseExtensionMainController`, `ManagerController`, `HelpController`, `ErrorController`, 로그인·비밀번호 화면, SSO, `/i18nMessage`)는 React 화면 검증 전까지 그대로 둔다 (삭제하지 않음).
- 설치: 기존 설정 화면(setup.jsp)이 `/setup/install` 을 호출하므로 `/api/setup/install` 과 같은 메서드로 함께 둔다. 설정 전 필터(`AppInitFilter`)는 `/api/setup/**` 도 통과시킨다.
- 보안 규칙 추가: `/api/join/**`, `/api/auth/password/**` 는 로그인 전 사용자(`anonymous`). 그 밖의 `/api/files/**`, `/api/progress/**` 는 로그인 사용자.
- 게시판은 `/api/databases/{conuid}/board/articles`(사용자, boardCode = 해당 DB vconnid) 와 `/api/manager/boards/{boardCode}/articles`(매니저, 관리 DB 인지 검사) 로 나눴다. 기존 `/board/**` interceptor 등록은 대상 경로가 없어졌지만 React 검증 전까지 그대로 둔다.

전환하면서 고친 권한 / 본인 확인 문제 (master 에도 같은 문제가 있다)
- QnA 수정 / 삭제: 다른 사용자의 글을 qnaid 로 수정·삭제할 수 있었고, 등록 / 수정 요청에 `answer` 를 넣으면 답변까지 바뀌었다. 작성자만(FORBIDDEN), 답변 전만 삭제(`answer.msg.notdelete`), 사용자 요청의 answer 는 무시한다. 삭제가 성공해도 "notdelete" 를 돌려주던 문제와 없는 글에서 NPE 가 나던 문제도 고쳤다.
- 사용자 파일 상세 / zip 내용 보기: 다른 사용자의 파일을 fileId 로 볼 수 있었다 → 본인 파일만 (`msg.file.notfound`).
- 쪽지 삭제: 다른 사용자의 쪽지 id 로 삭제 표시를 할 수 있었다 → `regId` 조건 추가.
- 게시판: 다른 DB 게시판의 글을 articleId 로 보거나 댓글 / 파일 / 수정 / 삭제할 수 있었다 → 글의 boardCode 확인(`BoardService.checkBoardArticle`). 첨부 파일 삭제도 해당 글의 파일만. 매니저 게시판 삭제가 boardCode 없이 호출되던 문제를 고쳤다.
- 파일 다운로드: 로그인 사용자 누구나 fileId 로 다른 사용자의 파일과 jdbc 드라이버 파일을 받을 수 있었다 → 본인 파일(관리자는 전체), 드라이버 파일은 `/api/admin` 아래로. contId 다운로드가 fileId 로 조회해 동작하지 않던 문제, 백업 파일 이력이 없을 때 NPE 도 고쳤다.
- 게시글 이미지 보기: fileId 로 만든 경로에 상위 경로(`..`)가 들어갈 수 있었다 → 허용 문자 제한. 응답은 `inline`.
- 플러그인 실행 이력 검색: 요청 파라미터 conuid 를 쓰던 것을 권한 검사를 거친 경로 conuid 로.

검증 (`ManagementApiTest`)
- QnA: 다른 사용자 수정 / 삭제 FORBIDDEN, 등록 시 answer 무시, 작성자 수정 / 삭제, 삭제된 글.
- 권한: USER 의 `/api/admin`, `/api/manager` 거부, ADMIN 의 DB 목록·DB 유형·사용자 목록.
- 가입: 로그인 전 아이디 확인 / 입력 검증 실패 / 가입 / 중복(DUPLICATES), 로그인 사용자는 가입 API 거부.
- DB 환경설정 key 검증(DATA_NOT_VALID), 게시판 글을 다른 DB 게시판 경로로 보기 / 삭제 / 댓글 거부.

검증 (`SqlWorkspaceApiTest`, MockMvc + 실제 security filter)
- 테스트 메타 DB 에 관리자와 H2 대상 DB(드라이버 jar 경로 등록)를 넣고 트랜잭션 롤백으로 지운다. 대상 DB 는 `build/tmp/api-test-target` 파일 DB.
- 실제 로그인 → `/api/auth/me` → 접속 목록 → workspace → service-menu → 테이블 목록 → SQL 조회(3건) / 여러 문장 실행(결과 2개) / 오류 SQL(오류 코드, errorLine) → 포맷 → SQL 파일 저장·목록·상세·삭제 → 탭 저장(PUT) → 로그아웃.
- 비로그인 / 로그인 실패 JSON, 다른 사용자 conuid · conuid 불일치 거부, CSRF 없는 실행 거부, GUEST 전용 API 거부.

## 3. 남은 과제 / 주의 사항

### 3.1 H2 메타 DB 버전 (운영 데이터)
- H2 를 **2.5.252** 로 올렸다 (사용자 요청). 메타 DB, 설치 화면의 예제 DB(testdb) 드라이버(`db/test/lib/h2-2.5.252.jar`, Maven Central 원본), `testdb-info.xml` 의 드라이버 파일 정보를 함께 바꿨다.
- 신규 설치: 테스트(빈 메타 DB 를 changeset 으로 생성)에서 스키마 생성과 SQL 실행까지 확인했다.
- **기존 설치(2.1.214 로 만든 `varsql.mv.db`)는 2.5.252 에서 바로 열리지 않는다** (`Unsupported database file version`). 이 브랜치로 기존 설치를 띄우기 전에 아래 이전 절차가 필요하다. 이전은 자동으로 하지 않는다 (사용자 데이터 보호).
  1. 서버 중지 후 설치 경로의 `varsql.mv.db` 를 백업한다.
  2. 구버전으로 내보내기: `java -cp h2-2.1.214.jar org.h2.tools.Script -url "jdbc:h2:file:<설치경로>/varsql" -user <id> -password <pw> -script varsql-backup.zip -options compression zip`
  3. 기존 파일을 옮겨 두고 신버전으로 가져오기: `java -cp h2-2.5.252.jar org.h2.tools.RunScript -url "jdbc:h2:file:<설치경로>/varsql" -user <id> -password <pw> -script varsql-backup.zip -options compression zip`
  4. 기동 확인. 실패하면 1의 백업 파일로 되돌리고 master(2.1.214)로 운영한다.
  - 접속 id/pw 는 설치 경로 `config/db.xml` 값이다. 사용자가 등록한 H2 대상 DB(예제 testdb 포함)도 파일 형식이 같으므로, 등록된 드라이버 jar 버전에 맞춰 같은 방식으로 이전한다.
  - 이 절차를 자동화하는 도구(설치 화면 또는 기동 시 감지)는 Docker 단계에서 검토한다.

### 3.2 화면(JSP)
- Tiles 는 Jakarta 미지원이라 이 브랜치에서 제거했다. 따라서 이 브랜치의 기존 JSP 화면은 렌더링되지 않는다 (master 에서는 그대로 동작).
- 화면은 React 로 대체하며, 대체 완료 전까지 운영은 master 를 사용한다.

### 3.3 확인 필요
- SSO `ALWAYS` 모드: `VarsqlSsoFilter` 가 인증 결과를 SecurityContext 에 넣지 않는다 (master 동일). Security 6 은 컨텍스트 명시 저장이 필요하므로 SSO 화면 전환 시 함께 검증.
- 운영 DB 종류(MySQL/Oracle/PostgreSQL 등)별 메타 DB 기동 테스트는 아직 H2 만 수행.
- deprecation 경고: `Specification.where`(28건) 등 — Spring Data 4 이전에 정리.
- ~~war 실행 시 changeset 탐색 실패~~ → 해결 (3.7).
- 설치 화면의 "테스트 DB 사용" 흐름: 개발 설치 경로(`build/dev-varsql-home`)에서 `POST /api/setup/install`(`useTestDb=Y`)로 확인했다 — 메타 DB / 예제 testdb(H2 2.5.252) 생성, 재기동 후 로그인과 testdb SQL 실행까지 정상. 단, 이때는 `bootRun`(클래스 디렉터리)이었으므로 war 의 `jar:nested:` 탐색 문제(위 항목)는 Docker 단계에서 따로 확인한다.
- REST 전환 후에도 남은 권한 확인 과제 (master 와 같은 동작, React 화면 작업 때 함께 정리):
  - ~~쪽지 답장 목록 본인 확인~~ → 해결 (3.9).
  - 배치 이력 상세(`GET /api/user/batch-histories/{histSeq}`)가 이력 소유자를 확인하지 않는다. 실행 이력(`VTEXECUTION_HISTORY`)에 소유자 정보가 없어 DB 변경 없이는 고칠 수 없다(쪽지 내용으로만 연결됨). 운영 반영 전 결정 필요.
  - ~~vconnid 를 받는 매니저 API 가 관리 DB 인지 확인하지 않음~~ → 해결 (아래 "매니저 API 관리 DB 확인").
- 다음 단계: React 화면 계속 (10 문서). React 화면 검증 후 화면 전용 컨트롤러 / JSP 정리.

### 3.4 설치 모드 CSRF (React 화면 작업 중 수정)
- 설치 모드(`!Configuration.isInit()`) 보안 설정이 기본(세션) CSRF 저장소를 써서, API 클라이언트가 토큰을 받을 수 없었다. `POST /api/setup/install` 이 CSRF 로 거부되고 없는 `/common/error/error403` 으로 forward 되어 `NoResourceFoundException` 이 났다.
- 설치 모드도 일반 모드와 같은 쿠키 저장소(`varsql_ct`, httpOnly false)와 `CsrfTokenRequestAttributeHandler` 를 쓰도록 바꿨다 (`SecurityConfigurer`). 변경 후 `./gradlew clean test :varsql-web:bootWar` 통과(core 28/28, web 35/35).

### 3.5 개발 실행 시 devtools
- `bootRun`(devtools 재시작 클래스로더)에서는 DB 를 열 때 `ConnectionInfoManager$FactoryHolder` 초기화 오류가 난다. core 의 Reflections 탐색이 `ConnectionInfoManager.class.getClassLoader()`(커밋 db109343 에서 의도적으로 바꾼 부분) 기준이라 web 의 `ConnectionInfoDaoImpl` 을 기본 클래스로더 쪽으로 만들고, 그쪽 `ApplicationContextProvider` 는 비어 있기 때문이다.
- core 는 바꾸지 않았다. war 에는 devtools(`developmentOnly`)가 들어가지 않으므로 운영 / Docker 는 영향이 없고, 개발 확인은 war 실행으로 한다 (10 문서 2장).

### 3.6 React 화면
- `frontend/` 에 작성. 구성, 실행 방법, 구현 / 검증 현황, 남은 화면은 10 문서에 정리했다.

### 3.7 war 실행 시 classpath 패턴 탐색 (신규 설치 실패 수정)
- 증상: war 로 실행한 빈 설치 경로에서 설치하면 `Table "VTUSER" not found` 로 실패. 로그 `change apply resource not found : classpath:config/db/changeset/h2/*.xml`.
- 원인: `ResourceUtils.getResources` 가 쓰는 daracl `PathMatchingResource` 가 Boot 3.2+ 중첩 jar URL(`jar:nested:/...war/!WEB-INF/lib/varsql-core.jar!/...`)을 파일 경로로 바꾸다 `InvalidPathException` 이 나 결과가 비었다. changeset 외에 SQL / DDL 템플릿, 환경설정 템플릿, DDL 변환 json 도 같은 경로로 찾으므로 war 에서는 이 기능들도 비어 있었다(기동 로그 `InvalidPathException` 135건).
- 수정(core): `ClasspathPatternResolver`(JDK 만 사용)가 `ClassLoader.getResources(디렉터리)` 로 시작점을 찾고, 디렉터리는 파일 탐색, jar / 중첩 jar 는 `JarURLConnection` 으로 항목을 읽어 glob(`*`, `?`, `**`)으로 맞춘다. 결과는 `ClasspathUrlResource`(daracl `AbstractResource` 상속, 경로 순 정렬). 찾지 못하거나 오류면 기존 daracl 탐색으로 넘어간다. jar 는 캐시 없이 열어 파일을 잠그지 않는다.
- 테스트: `ClasspathPatternResolverTest` 4건 (jar 항목, 디렉터리, 처리하지 않는 패턴, 실제 core 자원).
- 검증: war + 빈 개발 설치 경로(`build/dev-varsql-setup-home2`)에서 React 설치 화면으로 설치(예제 DB 포함) → 재기동(`InvalidPathException` 0건) → 새 관리자 로그인 → testdb SQL 실행(`MENU` 33건) 정상.
- 참고: 새 DB 를 처음 열 때 core `SQLManager` 의 "connection check" 가 약 10초 걸려 첫 진입이 20초 가까이 걸린다(기존 동작, 이번에 바꾸지 않음).

### 3.8 로그인 전 화면 작업 중 백엔드 수정
- CSRF: React 는 모든 요청에 `X-Requested-With` 를 보내므로, 기존 "ajax 요청은 CSRF 검사" 규칙 때문에 쿠키가 없는 첫 `/api` GET 이 거부(401 로 보임)됐다. `/api/**` 는 상태 변경 요청(POST/PUT/PATCH/DELETE)만 검사하고, `/api` 밖의 ajax 요청은 기존대로 모두 검사한다 (`SecurityConfigurer.csrfRequireRequestMatcher`). 테스트 `ManagementApiTest.apiCsrfAppliesOnlyToStateChange`.
- 설치 모드(`AppInitFilter`): `/app/**` 허용, ajax 요청은 `/setup` redirect 대신 JSON(`resultCode` 412, `messageCode` `app.setup.required`). 테스트 `AppInitFilterTest` 3건.
- 비밀번호 찾기: `GET /api/auth/password/reset-mode` 추가, `reset-mail` 은 EMAIL 모드가 아니면 403. 초기화 메일 링크를 `{siteAddr}/app/reset-password?token=` 로 변경.
- 가입: 비밀번호 확인 불일치를 422(`msg.valid.password.identical`, `body.item` = `confirmUpw`)로 거부.
- 변경 후 `./gradlew clean test :varsql-web:bootWar` 통과 (core 32/32, web 41/41).

### 3.9 사용자 환경설정 화면 작업 중 백엔드 수정
- 비밀번호 변경(`PUT /api/user/password`): 현재 비밀번호 필수(`@NotBlank`), 새 비밀번호 확인 불일치는 422(`msg.valid.password.identical`, `body.item` = `confirmUpw`). 현재 비밀번호가 틀리면 기존대로 `resultCode` 50001.
- 쪽지(기존 버그 수정, master 동일 동작이던 것):
  - 보낸 쪽지 목록: 검색어가 없으면 `'%null%'` 로 검색해 아무것도 안 보였다 → 검색어가 있을 때만 제목 조건.
  - 받은 쪽지 목록: 검색어를 쓰지 않았다 → 제목 검색.
  - 받은 쪽지 읽은 날짜: 첫 번째 받는 사람 값을 쓰고, 읽지 않았으면 `VarsqlDateUtils.timestampFormat(null)` 이 현재 시간을 돌려줘 늘 읽은 것으로 보였다 → 로그인 사용자의 값, 없으면 비움.
  - 답장: 받는 사람이 요청 값(`recvId=resend`)으로 저장돼 원래 보낸 사람에게 가지 않았다 → 원래 보낸 사람에게 보낸다. 받은 쪽지에만 답장할 수 있다(그 밖 403). 제목은 원래 쪽지 제목 앞에 `[re]`.
  - 답장 목록: 보낸 사람 / 받은 사람만 조회(그 밖 403, 없는 쪽지 404).
- guest 문의 등록 검증 오류 응답을 다른 API 와 같은 형식(422, `body.item` 필드 이름)으로 맞췄다.
- 테스트: `ManagementApiTest.profileAndPasswordChange`, `notesAreVisibleToParticipantsOnly` 추가.
- 변경 후 `./gradlew clean test :varsql-web:bootWar` 통과 (core 32/32, web 43/43).

### 3.10 상단 쪽지 알림 / 쪽지 보내기 작업 중 백엔드 수정
- 받는 사람 검색(`GET /api/user/users`):
  - 검색어가 없으면 `'%null%'` 로 검색하던 것을 고쳤고, 검색어가 없으면 빈 목록을 준다(사용자 전체를 내려주지 않음).
  - 응답을 고르는 데 필요한 값(`viewid`, `uid`, `uname`, `orgNm`, `deptNm`)으로 줄였다. 이전에는 이메일, 전화번호, 권한 등 사용자 정보 전체를 아무 사용자에게나 내려줬다.
  - `UserSpec.getUnameOrUid` 는 관리자 / 매니저 사용자 검색에도 쓰이므로, 검색어가 없을 때(null) 그 화면들도 전체가 나온다(검색어 조건 없음).
- 쪽지 보내기(`POST /api/user/notes`): 받는 사람(`recvId`, viewid 를 `;;` 로 구분)에서 빈 값 / 중복을 빼고, 없는 사용자가 있거나 0명 / 100명 초과면 422(`msg.valid.recvid`, `body.item` = `recvId`). 이전에는 아무 값이나 받는 사람으로 저장됐다.
- 실시간 알림 구독: `/user/topic/{viewid}` 는 로그인 사용자 본인 것만 구독할 수 있다(`UserTopicSubscriptionInterceptor`). 이전에는 로그인한 사용자면 남의 쪽지 / 차단 알림을 받을 수 있었다. 기존 JSP 화면도 본인 viewid 로 구독하므로 영향 없음.
- 테스트: `ManagementApiTest.recipientSearchReturnsMinimalFields`, 쪽지 보내기 받는 사람 검사, 새 쪽지 목록 / `UserTopicSubscriptionInterceptorTest`.
- 변경 후 `./gradlew clean test :varsql-web:bootWar` 통과 (core 32/32, web 47/47).

### 3.11 SQL 파일 탭 작업 중 백엔드 수정(기존 보안 문제)
- `POST /api/databases/{conuid}/sql-files` `mode=newfile`: 요청의 `sqlId` 를 그대로 저장해, 다른 사용자 파일 id 를 넣으면 그 파일을 덮어쓰고 소유자까지 바뀌었다 → 새 파일은 항상 새 id.
- `mode=addTab`: 다른 사용자 파일도 탭으로 추가돼 탭 목록(`GET .../sql-files/tabs`)으로 내용이 나갔다 → 본인 파일이 아니면 404, 탭 목록도 파일 소유자를 함께 확인.
- `DELETE .../sql-files/{sqlId}`: 같은 DB 의 다른 사용자 파일도 지울 수 있었다 → 본인 파일만.
- 서버 동작 메모(고치지 않음): `delTab-other` 에 `len` 이 없거나 0 이면 남길 탭까지 모두 지운다. 화면은 항상 남는 탭 수를 보낸다. `save-all` 은 `{sqlId}_param` / `{sqlId}_cursor` 가 없으면 문자열 'null' 을 저장하므로 화면이 기존 값을 함께 보낸다.
- 테스트: `SqlWorkspaceApiTest.sqlFileTabsKeepOrderAndOwnerOnly`(탭 추가 / 순서 / 닫기 / 다른 사용자 파일 덮어쓰기·탭·상세·삭제 차단).
- 변경 후 `./gradlew clean test :varsql-web:bootWar` 통과 (core 32/32, web 48/48).

### 3.12 SQL 파라미터 / 탭별 결과
- 서버 변경 없음. 실행(`sqlParam`)과 파일 저장(`mode=query` 의 `sqlParam`)은 기존 서버가 이미 처리한다.
- 테스트 추가: `SqlWorkspaceApiTest.sqlWorkspaceFlow` 에 `#{id}` 파라미터 실행(값이 바인딩되어 한 줄만 나오는지).
- 변경 후 `./gradlew test` 통과 (core / web 실패 0).
- 개발용 데이터 메모: 개발 서버(H2 파일 DB, `build/dev-varsql-setup-home2`)를 강제 종료한 한 번의 실행에서 그 실행 동안 쓴 데이터가 DB 파일에 남지 않았다. 사용자 데이터(`~/.varsql`)와는 무관. 이후 서버를 멈추기 전에 `CHECKPOINT SYNC` 를 실행한다.

### 3.13 매니저 / 관리자 / 작업 화면 도구 작업 중 백엔드 수정
- `ExceptionLogSpec`, `QnASpec`: 검색 구분 값이 없거나 모르는 값이면 500 → 기본 구분(제목 / 전체)으로 검색. 테스트 `SearchCategoryTest`.
- `BoardService`: 첨부 없는 댓글 저장 시 NPE → 파일이 있을 때만 업로드.
- `SQLUtils.stringParamListToMap`: SQL Task 파라미터가 비어 있으면 NPE → 빈 Map. 테스트 `SQLUtilsParamTest`.
- `FileImportExportServiceImpl.importFile`: 처리기가 없는 형식(csv)은 결과가 null 이라 NPE → `resultCode` 1000, "not supported import type".
- `commons-csv` 1.12.0 → 1.14.1: `daracl-common` 의 `CSVWriter` 가 `CSVFormat.Builder.get()`(1.13+)을 불러 CSV 내려받기 / 내보내기가 `NoSuchMethodError` 로 빈 응답이었다.
- React 화면 제공: `VarsqlWebMvcConfigurer`(`/app/**`, SPA fallback), `SecurityConfigurer`(`/app/**` 정적 자원), `AppInitFilter`(설치 화면 redirect), `varsql-web/build.gradle`(dist 묶기, `-PwithFrontend`), `Dockerfile`(JDK 21 / Tomcat 10.1, docker 미확인).
- 확인 사항: SQL 통계 DTO 의 `viewDt` 는 기존과 같이 값이 채워지지 않는다(화면은 `startTime` 으로 날짜를 만든다).
- 확인 사항: 예제 DB 처럼 URL 에 `AUTO_SERVER=TRUE` 가 있는 H2 는 첫 연결 때 H2 가 호스트 이름 역조회(`InetAddress.getHostName`)를 해서 이 PC 에서 수십 초 걸렸다(서버 재기동 후 첫 DB 진입). 앱 코드 문제는 아니다.
- 변경 후 `./gradlew test` 통과 (core 34 / web 50, 실패 0).

### 3.14 저장소 구조: backend / frontend (2026-12-20)
- varhub 와 같이 저장소 루트를 `backend/` + `frontend/` 로 나눴다. Gradle 루트(`settings.gradle`, `build.gradle`, `gradlew`, `gradle/`, `gradle.properties`, `lombok.config`, `libs/`, `helpers/`, `jdbcDriver/`)와 `varsql-core`, `varsql-web` 은 `backend/` 아래로 옮겼다(추적 파일은 `git mv`, `varsql-web` 은 지운 채 스테이징 안 된 파일이 있어 일반 `mv`). 루트에는 `frontend/`, `docs/`, `Dockerfile`, `README.md`, `LICENSE.txt` 가 남는다.
- 개발용 설치 폴더(`build/dev-varsql-home`, `build/dev-varsql-setup-home2`, `build/alt-*`)는 `backend/build/` 로 옮겼다(옮기기 전에 H2 `CHECKPOINT SYNC`, 서버 정지). 이 문서의 앞 절에 나오는 `build/...`, `varsql-web/...` 경로는 이제 `backend/` 아래다.
- 경로 수정: `backend/varsql-web/build.gradle`(`frontendDir = rootProject.file('../frontend')`), `Dockerfile`(`WORKDIR /build/backend` 에서 gradle, war 경로 `/build/backend/varsql-web/build/libs`), `.dockerignore`(`**/.gradle`), `.gitignore`(모듈 Eclipse 파일 / target 을 `backend/*/...`).
- 빌드는 `cd backend && ./gradlew test :varsql-web:bootWar`. 옮긴 뒤 통과(core 34 / web 54, 실패 0), war 에 `frontend/dist` 가 들어간다. 개발 서버를 `backend/build/dev-varsql-setup-home2` 로 다시 띄워 확인.
- 옮긴 뒤 DB 선택 시 `EC_FACTORY_CONNECTION_ERROR`(jdbc driver load fail, 옛 경로 `varsql/build/...`): 설치 화면이 개발 설치 폴더의 `config/varsql.properties` `file.upload.path`, 예제 DB URL(`VTCONNECTION.VURL`), 내보낸 파일 경로(`VTFILE.FILE_PATH`)를 절대 경로로 저장해 두었다. 두 개발 폴더(dev-varsql-setup-home2, dev-varsql-home)에서 백업(`config/varsql.properties.bak-20261220`, H2 `varsql-backup-20261220.zip`) 후 `varsql/build/` → `varsql/backend/build/` 로 바꾸고 서버를 다시 띄웠다. 설치 폴더를 옮기면 이 세 곳을 같이 고쳐야 한다(코드 변경 없음, 기존 동작).

### 3.15 DB 탭 저장 / 복원, DB 새로 고침 (2026-12-20)
- React 메인 화면이 기존 탭 저장 API(`connTabInfo`, `connection-tabs`)를 쓰도록 연결했다(docs/10).
- 기존 버그 수정(`DatabaseServiceImpl.connTabInfo`): `del` 에서 `updateNextTabPrevVconnid` 에 viewid / vconnid 를 바꿔 넘겨 가운데 탭을 닫으면 다음 탭 연결이 갱신되지 않았다. 저장된 탭이 없을 때 `del` / `moveTab` NPE, 이미 있는 탭 `add` 시 중복 행도 막았다. 테스트 `SqlWorkspaceApiTest.connectionTabsPersist`.
- 개발 서버 데이터: `dev-varsql-setup-home2` 에 테스트 DB testdb2(CUSTOMER, ORDERS, V_CUSTOMER_ORDER), testdb3(PRODUCT, STOCK, SEQ_PRODUCT)를 H2 파일로 만들고 VTCONNECTION 에 00002 / 00003 으로 넣었다(testdb 행 복사, 감사 이력 행은 없음). 메타 DB 백업 `varsql.mv.db.bak-20261220-2`.
- 주의: 실행 중인 서버의 war 를 `bootWar` 로 덮어쓰면 서버가 깨진다(404). 또 서버를 강제 종료하면 그 실행에서 H2 메타 DB 에 쓴 내용이 사라질 수 있다(3.14 의 경로 수정이 한 번 사라져 다시 적용). 빌드 전에 서버를 멈추고, 멈추기 전에 `CHECKPOINT SYNC`.

### 3.16 DB 비교를 기존 화면 동작으로 (2026-12-20)
- React DB 비교(`DbComparePage.tsx`)를 기존 `dbCompareMgmt.jsp` 의 동작(좌우 객체 그리드, 검색, 스크롤 동기화, Compare view, 대소문자, Select / Reverse compare, 비교결과 요약 / 글, html 결과 다운로드, 좌우 컬럼 비교 그리드)으로 다시 만들었다. 비교 규칙은 `pages/manager/dbCompare.ts`, 테스트 `tests/manager/db-compare*.test.*`.
- 서버 API 변경 없음(`/api/manager/diff/object-types`, `/api/manager/common/objects/metadata`). DB 목록 응답의 `vdbschema` 를 스키마 기본값에 쓴다.
- 그리드 스크롤 동기화는 @daracl/grid 에 공개 API 가 없어 내부 스크롤 객체(`gridMain.getScroll()`)를 쓴다. 그리드 버전을 올릴 때 확인할 것.
- 비교결과 보고서(2026-12-20): 화면 결과를 상태 타일 / 비율 막대 / 객체별 결과(펼치면 다른 점 표)로 바꾸고, 결과를 HTML / Excel(xlsx) / PDF 로 내려받는다. 상태 색은 상태 전용 색(동일 #0aac23, 다름 #fbb315, 대상에 없음 #dc3c3d, 원천에 없음 #f18a59)이며 늘 이름과 함께 쓴다.
  - PDF: `pdfkit` 0.20.2 를 직접 의존성으로 추가(이미 @daracl/grid 가 쓰던 같은 버전, 오프라인 설치). 브라우저 빌드에 표준 글꼴이 없어 NotoSansKR 을 문서 기본 글꼴(`font` 옵션)로 넘긴다. 쓴 글자만 넣어 파일이 작다(수십 KB). 타입은 `src/types/pdfkit.d.ts`.
  - Excel: 외부 라이브러리 없이 `common/utils/xlsx.ts` 로 xlsx(STORE zip, 스타일 / 머리글 고정 / 자동 필터) 를 만든다. 시트: 요약 / 객체 목록 / 상세 차이.
  - 개발 서버(Vite)는 pdfkit 을 처음 불러올 때 의존성을 다시 최적화하며 화면을 한 번 새로 고칠 수 있다.


### 게시판 HugeRTE 편집기

- 패키지: hugerte 1.0.15, @hugerte/hugerte-react 2.0.2, dompurify 3.4.17(모두 MIT).
- 본체, 모델, silver 테마, 아이콘, oxide / oxide-dark 스킨(skin.js, content.js 의 Resource 등록), 플러그인(autolink, code, codesample, image, link, lists, searchreplace, table)을 import 해 CDN 없이 쓴다. skin_url / content_css 는 default 또는 dark(리소스 이름).
- npm 에 한국어 언어 팩이 없어 쓰는 글만 src/common/components/editor/hugerteKo.ts 에 옮겼다.
- 서버(MarkdownXssUtils)는 바꾸지 않았다. 저장 형식만 markdown → HTML 로 바뀌며, 이전 글은 첫 태그로 구별해 markdown 으로 보여 준다.
- 테스트: happy-dom 21 에서 DOMPurify 가 요소를 모두 지우므로 tests/setup.tsx 에서 편집기를 textarea 로 바꾸고, HTML 정리 검사 2건은 그 환경에서 건너뛴 뒤 Chrome 에서 같은 검사를 돌려 통과를 확인했다.

## DB 메타 mapper 점검(db/ext)

- 이름 목록 바인딩: 91곳의 `col in (${item})`(Java 에서 `'이름'` 문자열을 이어 붙여 넣음)을 `<foreach>` + `#{name}` 으로 바꿨다. 이름에 `'` 가 있으면 SQL 이 깨지고 주입도 가능했다. Java 는 DbMetaUtils.nameChunks 로 1000개씩 나눈 `List<List<String>>` 를 넘긴다(AbstractDBMeta, TableInfoHandler, TableInfoMysqlHandler, MysqlDBMeta).
- MySQL / MariaDB / CUBRID `SHOW CREATE` 의 이름은 DatabaseParamInfo.getQuotedObjectName / getQuotedSchema(백틱 이스케이프)로 감싼다. Oracle / Tibero / Sybase 의 `'${schema}'` 는 `#{schema}` 로 바꿨다.
- Oracle / Tibero indexMetadata: Java 가 넣지 않는 custom.indexNameList 를 보고 있어 선택한 인덱스로 좁혀지지 않던 것을 objectNameList 로 고쳤다.
- H2 2.x(h2Mapper.xml): 표·뷰 컬럼과 PK 조인에 스키마 조건 추가(다른 스키마의 같은 이름 표 컬럼이 섞였다), trigger 상세 별칭(OBJECT_NAME)과 TIMING, sequence CACHE, indexMetadata 끝의 `;` 제거, functionList 정렬, indexScript 에 unique 여부(type UQ), triggerScript 추가.
- H2 1.4.200(h2Mapper-1.4.200.xml): 위와 같은 조인·trigger·sequence 수정, viewList 의 없는 컬럼(TABLE_TYPE) 제거, objectMetadataList / triggerScript 추가, indexScript 를 DDL 템플릿이 쓰는 행 모양으로, functionScript 의 'PUBLIC' 고정 제거.
- PostgreSQL / CUBRID 11.1 triggerMetadata: 이름 별칭(NAME → OBJECT_NAME)과 TIMING, CUBRID 11.1 은 `where` 없이 `and` 로 시작하던 조건을 고쳤다.
- CUBRID: 트리거 DDL 이 부르는 objectScriptSource 가 두 mapper 모두에 없어 db_trigger 로 만드는 문장을 추가했다(CUBRID 서버로는 아직 확인하지 못함).
- Sybase: tableColumnComments 의 컬럼 주석이 표 주석 유무로 걸러지던 것을 고쳤다. sybaseMapper-old.xml 에 DDL 이 부르는 tableScriptColumn / tableConstraints / tableColumnComments 를 기존 ASE 카탈로그 문장으로 추가했다(서버 확인 못함).
- 검사: varsql-core MetaMapperTest — 12개 mapper 를 MyBatis 로 엄격하게 읽고, h2Mapper.xml 의 모든 메타·스크립트 문장을 H2 2.5.252 메모리 DB 에서 실행(트리거 DDL 은 지우고 다시 만들기까지). h2Mapper-1.4.200.xml 은 H2 1.4.200 jar 로 같은 검사를 따로 돌려 통과했다.
- 남은 일: MySQL / MariaDB 는 `upper(TABLE_SCHEMA)=#{schema}` 로 스키마를 대문자로 비교하고, SHOW CREATE 에 스키마를 붙이지 않아 접속 기본 DB 기준으로 동작한다(동작 변경이라 그대로 둠).

## varhub-core 비교 개선(varsql-core)

varhub-core 는 varsql-core 에서 갈라진 코드라 공통 파일 250개를 비교해, 업무 기능이 아닌 버그 수정 / 보안 / 안정성 변경만 옮겼다. SQL 파서 교체(daracl-sql-parser), 메타 조회 방식 변경(MetaSqlManager), SQL 감사, JNDI, 결과 컬럼 키 변경처럼 구조나 화면 계약이 바뀌는 것은 옮기지 않았다.

- 보안
  - JdbcUrlValidator 추가: 접속만 해도 파일 접근 / 코드 실행이 되는 드라이버 옵션(H2 INIT, MySQL allowLoadLocalInfile / autoDeserialize, PostgreSQL socketFactory / loggerFile 등)과 원격 JNDI / LDAP 값을 막는다. 커넥션 풀(DBCP2 / Hikari), 메타용 DataSource(SQLManager), 접속 테스트(JdbcUtils)에서 검사한다.
  - ConnectionInfo.toString 과 SQLManager 오류 로그에 비밀번호가 그대로 남던 것을 가렸다.
  - 데이터 이관(DBReader) 정렬 컬럼이 ORDER BY 에 그대로 들어가던 것을 식별자만 받도록 막았다.
- 버그
  - 관리자 DB 설정 저장 뒤 getConnectionInfo(connid, true) 의 reload 값을 쓰지 않아 풀 초기화 / 재시작 전까지 옛 설정으로 접속하던 것: ConnectionFactory.reloadConnectionInfo 가 옛 풀과 메타 DataSource 를 닫고 다시 읽는다.
  - JdbcUtils.hasMethodName 이 Class 객체의 메서드를 찾아 네트워크 타임아웃이 걸리지 않던 것. 호출마다 만들던 스레드 풀 대신 데몬 executor 하나를 같이 쓴다.
  - SQLDataType: 화면 문자열 파라미터(#{id,dataType=INTEGER})를 (int) 로 바꿔 ClassCastException, BIGINT 는 setInt, NUMERIC 은 소수부 잘림, BIT 는 setByte. SQLValueConverter 로 타입에 맞게 바꾸고 실패하면 SqlParameterConvertException(파라미터 이름 / 기대 형식).
  - PasswordCryptionFactory 초기화 실패(짧은 키의 Error 등)가 NullPointerException / NoClassDefFoundError 로 나던 것을 원인과 함께 실패하도록.
  - FileImportExecutor 파일이 없을 때 NullPointerException.
- 커넥션 풀
  - 풀이 만들어져 있으면 잠금 없이 돌려주는 빠른 경로, 종료한 connid 는 풀을 만들기 전에 거부, 풀을 닫기 전에 생성 표시를 먼저 내림.
  - poolShutdown 이 잡고 있는 잠금 객체를 지워, 기다리던 요청과 새 요청이 같은 connid 풀을 동시에 만들 수 있던 것을 고쳤다(varhub 에도 남아 있는 문제).
  - 커넥션 옵션 IDLE_CONNECTION_EVICT_MINUTES / TRANSACTION_ISOLATION(풀 설정이라 드라이버 속성으로 넘기지 않음). 기본값은 예전과 같다(DBCP2 30분, READ_COMMITTED).
  - Hikari: 최소 유휴 수를 넣지 않아 최대 수만큼 커넥션을 늘 열어 두던 것, 커넥션 옵션을 드라이버에 넘기지 않던 것.
  - DBCP2 커넥션은 등록된 PoolingDriver 에 바로 요청한다.
  - ConnectionInfoDao 스캔: reflections 새 Scanners, 주석 없는 하위 클래스 건너뜀.
- 테스트: JdbcUrlValidatorTest, SQLValueConverterTest, SQLDataTypeTest, SQLDataTypeH2Test(실제 H2 바인딩), ConnectionDBCP2Test, DBReaderSortColumnTest. varsql-core 179건, varsql-web 55건 통과.
- 추가 테스트(ConnectionFactoryReloadTest, H2 메모리 DB 2개로 DAO 를 바꿔 검사 9건): 설정 변경 뒤 reload 하면 옛 풀을 닫고 새 설정으로 접속, reload 하지 않으면 캐시 사용, 잘못된 설정으로 reload 하면 캐시를 비우고 설정을 고치면 회복, 종료 표시는 reset 전까지 유지, 커넥션을 받는 중 reload, 첫 동시 요청 16x200 에서 접속 정보 한 번만 읽기, 종료 뒤 다시 읽지 않고 거부, 종료해도 잠금 객체 유지, 종료 / 초기화 반복 중 커넥션 받기.
- 이 테스트로 찾은 문제: DBCP2 maxWait 가 무한(기본값)이라 풀 종료 / 초기화와 겹친 요청이 닫힌 풀에서 돌아오지 않았다. ConnectionInfo.maxWait(없으면 60초, ConnectionContants.DEFAULT_MAX_WAIT_MILLIS)로 기다린다.
- 옛 동작(reload 무시, 잠금 삭제, 무한 대기)을 잠깐 되살려 돌리면 9건 중 5건이 실패하는 것을 확인했다. varsql-core 188건, varsql-web 55건 통과.

### 매니저 API 관리 DB 확인 (2026-12-20)
- 문제: 매니저 API(통계, SQL 이력, 공통 객체 조회, 데이터 / DDL 백업, DB 비교, 사용자 DB 차단, SQL / 데이터 이관 작업 등록, DB 그룹 - DB 연결)가 받은 vconnid 가 그 매니저가 관리하는 DB 인지 확인하지 않았다. 다른 DB 의 vconnid 를 넣으면 그 DB 의 SQL 이력과 객체 목록을 볼 수 있었다 (master 동일).
- 수정: `ManagerDbAuthInterceptor` 를 `/api/manager/**` 에 등록했다. `vconnid`, `sourceVconnid`, `targetVconnid`(같은 이름을 여러 번 보내도 모두), DB 그룹 - DB 연결의 `selectItem`(쉼표 목록)을 매니저 DB 목록(`ManagerCommonServiceImpl.selectdbList`, 화면 DB 목록과 같은 기준)과 비교한다. 관리자는 검사하지 않는다. 게시판은 기존대로 컨트롤러가 경로의 boardCode 를 확인한다.
- `VarsqlAccessDeniedException` 응답 코드를 ERROR(500) 에서 FORBIDDEN(403) 으로 바꿨다. 화면은 "접근 권한이 없습니다." 를 보여 준다.
- 테스트: `ManagementApiTest.managerApiIsLimitedToManagedDatabases` — DB_1 만 관리하는 매니저로 관리 DB 는 성공, 다른 DB 는 13개 요청 모두 403, 관리자는 통과. 인터셉터 등록을 빼면 실패하는 것을 확인했다.
- ~~남은 일: 작업(task) / 스케줄의 수정, 실행, 이력 API 는 taskId / jobUid 로 받아 관리 DB 확인이 없음~~ → 해결 (아래 "작업 / 스케줄 관리 DB 확인").

### 작업 / 스케줄 관리 DB 확인 (2026-12-20)
- 문제: 작업 / 스케줄 API 는 vconnid 대신 taskId / jobUid 를 받아, 다른 매니저 DB 의 작업을 실행, 복사, 삭제, 수정하거나 이력을 볼 수 있었다. 목록도 모든 DB 의 작업 / 백업 스케줄을 보여 주었다.
- 확인 로직은 `ManagerDbAccessService` 에 모았다. 관리자는 제한 없음.
  - SQL 작업은 vconnid, 데이터 이관 작업은 source / target 이 모두 관리 DB 여야 한다.
  - 백업 스케줄은 연결된 DB, 작업 실행 스케줄은 jobData(`mappedTaskList`)에 묶인 작업 모두가 관리 DB 의 것이어야 한다.
- `ManagerDbAuthInterceptor` 가 확인하는 범위를 넓혔다.
  - 경로의 taskId(`/api/manager/tasks/{sql|data-migration}/{taskId}/**`), jobUid(`/api/manager/jobs/{jobUid}/**`, `cron-preview` / `options` 는 제외).
  - 수정 저장의 taskId / jobUid 파라미터: 원래 작업이 다른 DB 면 관리 DB 로 바꾸는 요청도 거부한다.
  - 작업 실행 스케줄 저장(`POST /api/manager/task-jobs`): 화면이 vconnid 에 `task` 를 보내므로 vconnid 는 보지 않고 jobData 에 묶인 작업을 확인한다. 바로 앞 수정(관리 DB 확인)이 이 저장을 403 으로 막던 문제도 이것으로 고쳤다.
- 목록 필터: SQL 작업, 데이터 이관 작업(source / target 모두), 작업 실행 스케줄의 작업 선택 목록, 데이터 / DDL 백업 스케줄 목록이 관리 DB 의 것만 돌려준다 (저장소 메서드에 vconnids 인자 추가, null 이면 전체, 빈 목록이면 빈 결과).
- 함께 고친 것: `TaskSqlRepository.findTaskInfo` / `TaskTransferRepository.findTaskInfo` 가 taskId 를 `contains`(부분 일치)로 찾던 것을 `eq` 로 바꿨다.
- 테스트: `ManagementApiTest.managerTaskAndJobApiIsLimitedToManagedDatabases` — 목록 4종 필터, 다른 DB 작업의 이력 / 실행 / 복사 / 삭제 / 수정 저장, 다른 DB 스케줄(백업, 작업 묶음)의 상세 / 이력 / 제어 / 삭제 / 수정 저장, 작업 실행 스케줄 저장(관리 DB 작업은 통과, 다른 DB 작업은 403)을 확인한다. 목록 필터를 끄거나 id 확인을 끄면 각각 실패하는 것을 확인했다.
- 남은 일: 작업 실행 스케줄(`TASK_EXECUTE_JOB`) 목록은 DB 컬럼이 없어(jobData JSON 안에 작업 id) 그대로 모두 보여 준다. 이름만 보이고 상세 / 실행 / 수정은 위 확인으로 막힌다.

## SQL 엔진 / 템플릿 교체 (2026-12-20)

- 라이브러리: `varsql-token-converter`, druid, handlebars(서버) 를 빼고 `libs/daracl-sql-parser-0.0.10.jar`, `libs/daracl-sql-formatter-0.0.2.jar`(varhub 와 같은 jar), antlr4-runtime, commons-jexl3 을 넣었다.
- SQL 파싱(varhub 와 같게): `SQLParserUtils`, `SQLParamUtils`, `ParameterMapping` 을 옮기고 `SqlSourceBuilder` 는 이 위의 얇은 창구로 바꿨다. 파싱이 실패하면 이전처럼 SQL 을 그대로 실행 목록으로 돌린다.
  - 동적 SQL: `#{name}`, `{{if}}`, `{{where}}`, `{{set}}`, `{{trim}}`, `{{choose}}/{{when}}/{{otherwise}}`, `{{foreach}}`, `{{@fn:uuid()}}`(`VarsqlSqlFunctions`). `${}` 문자 치환은 막는다.
  - 오류 코드: EC_SQL_MISSING_PARAMETER(10004) ~ EC_SQL_TYPE_MISMATCH(10008). 값이 빠진 파라미터는 실행하지 않고 이 코드로 알린다.
  - 포맷: `VarsqlFormatterUtil`(DynamicSqlFormatter). 작업 화면의 varsql 포맷은 `VarsqlFormatterImpl` 을 쓴다.
- 서버 DDL / SQL 템플릿(`db/template/{ddl,sql}/*.xml`, `config/db.xml`)을 varhub 의 JEXL(JXLT) `TemplateFactory` 로 옮겼다. 이전 handlebars 결과와 비교해 차이는 모두 이전 오류(따옴표 escape, NOCYCLE, 빠진 컬럼 이름 / 줄바꿈 등) 수정이었다. 결과는 `TemplateSnapshotTest` 가 확인한다(줄 끝은 LF).
- 사용자 템플릿(객체 메뉴 코드 생성, 텍스트 변환)도 JEXL 로 바꾸고 서버에서 실행한다: `POST /api/databases/{conuid}/utils/template-render` → `UserTemplateFactory`.
  - 보안: RESTRICTED 권한 + 헬퍼 네임스페이스 `h`(`UserTemplateHelpers`)만, new / import / pragma 막음, 템플릿 64K, 결과 2M, 3초 넘으면 중단.
  - 이전에 저장한 handlebars 템플릿은 실행하지 않고 "기본값으로" 를 안내한다(JEXL 만 지원).
- 테스트: `SQLParserUtilsTest`, `SQLParamUtilsTest`, `SQLParamJdbcTypeH2Test`, `VarsqlFormatterUtilTest`, `TemplateSnapshotTest`, `SQLTemplateFactoryTest`, `TemplateFactoryTest`, `SqlSourceBuilderTest`, `UserTemplateFactoryTest`, `SqlWorkspaceApiTest`(빠진 파라미터, 동적 SQL, template-render). 전체 backend 테스트 core 245 / web 57 통과.

## 테이블 생성 SQL 의 PK (2026-12-20)

- 도구 > 테이블 생성 SQL 만들기에서 PK 를 골라도 만든 SQL 에 PK 가 빠지던 이전 오류: `DatabaseSourceGenImpl.createTableDDL` 이 제약 템플릿(`DDLTemplateCode.TABLE.constraintKey`)을 쓰지 않았다. 이제 함께 만들어 `ALTER TABLE … ADD CONSTRAINT pk_… PRIMARY KEY (…)` 를 붙인다. `SqlWorkspaceApiTest` 가 확인한다.
- `config/db.xml` 은 LF 로 맞췄다(`TemplateSnapshotTest` 가 줄 끝까지 비교).

## 서버 메시지 다국어 (2026-12-21)

- 언어: `VarsqlLocaleResolver`(SessionLocaleResolver 확장) — 세션 언어(로그인 / 환경설정에서 정함) → 로그인 사용자 언어 → Accept-Language(React 가 고른 언어) → 영어. 지원 언어는 기존 `LocaleConstants`(ko / en / ja / zh).
- 문구: 기존 `nl/messages*.xml`(기본 파일은 영어)을 `ServerMessages` 로 읽는다. `{0}` 번호 자리와 기존 화면의 이름 자리(`{errorCode}`)를 채우고, `\n` / `<br/>` 는 줄바꿈으로 바꾼다.
- 적용한 곳
  - `VarsqlUtils.failResult`: messageCode 가 있으면 resultMessage 를 그 문구로(notFound, 답변 있는 글 삭제, 설치 필요, 검증 메시지 등).
  - `GlobalExceptionHandler`: 오류 화면 이름 → `error.*` 키(권한 없음, 차단 DB / 사용자, 연결 오류, 다운로드 오류, 게시판 오류, 기본은 `error.default` + 오류 코드). 사용자에게는 예외 클래스 / 메시지를 보이지 않고, 관리자만 다음 줄에 덧붙인다. header.messageCode 도 넣는다.
  - 로그인 실패 / 차단 사용자(`VarsqlAuthenticationFailHandler`): `msg.login.fail`, `error.blocking.user`.
  - 사용자 템플릿(JEXL) 오류: `UserTemplateFactory` 가 `VarsqlRuntimeException.withMessage(키, 인자)` 로 `template.error.*` 키를 넘기고 web 이 요청 언어로 바꾼다(키가 없으면 한국어 기본 문구).
- 추가 키(5개 파일): `msg.data.notfound`, `msg.file.notfound`, `answer.msg.notdelete`, `app.setup.required`, `template.error.*`(10개).
- 함께 고친 오류: 삭제된 사용자의 SQL 이력이 있으면 매니저 SQL 로그 조회가 `EntityNotFoundException` 으로 실패했다. `SqlHistoryEntity.regInfo` 에 `@NotFound(IGNORE)` 를 달고 사용자 자리에 사용자 키를 보인다(테스트 클래스 실행 순서에 따라 `ManagementApiTest` 가 깨지던 원인).
- 테스트: `ServerMessagesTest`, `SqlWorkspaceApiTest`(로그인 실패 ko / en / ja / zh / fr, 템플릿 오류 ko / en), `ManagementApiTest`(삭제된 사용자의 SQL 로그), `UserTemplateFactoryTest`(메시지 키). core 245 / web 58 통과.

## 객체 패널 스키마 선택 / schema 파라미터 바인딩 순서 (2026-12-21)

- 증상: `GET /api/databases/{conuid}/objects?schema=X` 가 X 가 아니라 접속 기본 스키마의 객체를 돌려줬다.
- 원인: Spring 은 경로 변수(`{conuid}`)를 요청 파라미터 다음에 바인딩한다. `DBMetadataRequestDTO.setConuid` → `DatabaseParamInfo.setDatabaseInfo` 가 `schema = baseSchema` 로 덮어썼다. 기존 화면은 conuid 가 요청 파라미터(먼저)라 드러나지 않았다.
- 수정: `setDatabaseInfo` 는 받은 스키마가 없을 때만 기본 스키마로 채우고, `setSchema` 는 DB 정보 전이면 빈 값을 그대로 둔다(나중에 기본 스키마). 순서와 상관없이 같은 결과.
- 테스트: `SqlWorkspaceApiTest`(다른 스키마의 객체 목록 / 메타 정보, 빈 스키마 = 기본 스키마), 프론트 `tests/workspace/schema.test.ts`.

## ERD 보기 / FK 관계 조회 (2026-12-21)

- 새 기능(기존 화면에는 없음). 도구 > 유틸리티 > ERD 보기.
- `varsql-core` `com.varsql.core.db.meta.ForeignKeyMeta` : JDBC 표준 메타(`DatabaseMetaData.getTables` + `getImportedKeys`)만 써서 스키마의 FK 를 읽는다. DB 종류별 SQL 없음, 사용자 DB 에 아무것도 만들거나 바꾸지 않는다.
  - database 이름을 쓰는 DB(mysql 등, `DBVenderType.isUseDatabaseName`)는 catalog, 그 밖에는 schema 로 찾는다.
  - 드라이버가 FK 메타를 주지 않으면(SQLFeatureNotSupportedException) 빈 목록, 테이블 하나를 읽지 못하면 그 테이블만 건너뛴다.
- `DatabaseUtilsController` : `GET /api/databases/{conuid}/utils/erd`(현재 스키마 / 스키마 목록), `GET /api/databases/{conuid}/utils/erd/relations?schema=`(FK 목록).
- 테스트 : `SqlWorkspaceApiTest` 에 FK 가 있는 테이블(API_TEST_CHILD)을 더해 관계 조회와 다른 스키마(빈 목록)를 확인.
- 화면과 그림 모듈(@daracl/diagram)은 docs/10 의 3.0.13.
