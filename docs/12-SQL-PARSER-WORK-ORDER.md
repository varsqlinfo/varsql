# 작업지시서 — daracl-sql-parser : DB 고유 리터럴 해석 보완

작성일 2026-12-26 · 요청처 VarSQL(2.3.0) · 대상 `daracl-sql-parser` (Java)

## 1. 대상과 범위

| 항목 | 내용 |
| --- | --- |
| 고칠 저장소 | `F:\08.varhub\02.sources\daracl-sql-parser` (Gradle, `com.daracl:daracl-sql-parser`, 현재 `version = '0.0.7'`) |
| 고칠 패키지 | `com.daracl.sql.parser` (`engine/ExpressionParser.java` 가 중심). `com.daracl.sql.dynamic` 은 고치지 않는다 |
| VarSQL 이 쓰는 곳 | `backend/libs/daracl-sql-parser-0.0.7.jar` → `varsql-core` 의 `SQLParserUtils` (`DynamicSqlUtil.extract(id, dbType, sql, params)`) |
| 대상이 아닌 것 | 프런트엔드의 npm 패키지 `@daracl/sql-parser`(`F:\09.opensource\daracl\ui-sql-parser`). 이번 오류는 서버(Java) 파서에서 난다. npm 쪽에 같은 문제가 있는지는 확인하지 않았다 |

작업 전에 대상 저장소의 `AGENTS.md` 를 읽고 따른다(JDK 17 바이트코드, 외부 파서 엔진 금지, `-Xlint:all` 경고 0, 주석 · 문서 한국어, 성능 판정 기준).
대상 저장소에는 미커밋 변경이 있다(`docs/performance/*`, `scripts/*`). 건드리지 않는다.

## 2. 배경 — 지금 무슨 일이 일어나는가

VarSQL SQL 편집기에서 DB 고유 리터럴이 든 문장을 실행하면 파서가 문법 오류를 낸다.
문장은 그대로 DB 에 전달되어 **실행은 성공**하지만 다음 문제가 남는다.

1. 서버 로그에 실행할 때마다 ERROR 가 남는다.
   `SQLParserUtils@parseResponseResult:82 - parse : Rendered SQL parse (H2): syntax error, expect ), actual 'WITH', pos 517 …`
2. 문장 종류를 알 수 없어 `OTHER` 로 처리된다. 결과 메시지는 VarSQL 쪽에서 첫 단어로 보완했지만(`INSERT count : 1`), 그 밖의 종류별 처리는 적용되지 않는다.
3. 파싱에 실패하면 **입력 전체가 한 문장으로** 넘어간다(문장 분리 안 됨). 여러 문장을 한 번에 실행할 때 이런 리터럴이 하나라도 있으면 분리 실행이 되지 않는다.

VarSQL 의 DB 종류와 파서 방언의 대응(`SqlDialectType.of`): `mysql`, `mariadb`, `postgresql`, `oracle`·`tibero`, `sqlserver`·`sybase`, `h2` 는 각 방언, **그 밖(cubrid, db2, derby, hsqldb, sqlite, firebird, clickhouse, altibase)은 모두 `STANDARD`** 로 해석된다.

## 3. 확인한 실패 목록

`daracl-sql-parser-0.0.7.jar` 의 `SqlParserUtils.parseStatements(sql, dbType)` 에 66개 문장을 넣어 측정했다(2026-12-26). 실패 31건, 성공 35건.

### 3.1 실패 (고칠 것)

| # | dbType(방언) | 구문 | 예시 | 오류 |
| --- | --- | --- | --- | --- |
| A1 | h2, hsqldb(STANDARD), postgresql | `TIME WITH TIME ZONE '…'` | `values (TIME WITH TIME ZONE '10:20:30+09:00')` | `expect ), actual 'WITH'` |
| A2 | h2, hsqldb(STANDARD) | `TIMESTAMP WITH TIME ZONE '…'` | `values (TIMESTAMP WITH TIME ZONE '2026-01-02 10:20:30+09:00')` | 같음 |
| A3 | h2 | `TIMESTAMP WITHOUT TIME ZONE '…'` | `select TIMESTAMP WITHOUT TIME ZONE '2026-01-02 10:20:30'` | `actual 'TIME'` |
| A4 | postgresql | `TIMESTAMP(3) '…'` (정밀도) | `select TIMESTAMP(3) '2026-01-02 10:20:30.123'` | `actual ''2026-…''` |
| B1 | postgresql | `TIMETZ '…'`, `TIMESTAMPTZ '…'` | `values (TIMETZ '10:20:30+09')` | `expect ), actual ''10:20:30+09''` |
| B2 | cubrid(STANDARD) | `DATETIME '…'`, `TIMESTAMPTZ '…'`, `TIMESTAMPLTZ '…'`, `DATETIMETZ '…'`, `DATETIMELTZ '…'` | `values (DATETIME '2026-01-02 10:20:30.123')` | 같음 |
| B3 | postgresql | 목록에 없는 타입 이름 `point '(1,2)'` | `values (point '(1,2)')` | 같음 |
| B4 | h2 | `GEOMETRY '…'` | `values (GEOMETRY 'POINT (1 2)')` | 같음 |
| B5 | postgresql | 스키마가 붙은 타입 `pg_catalog.int4 '1'` | `select pg_catalog.int4 '1'` | `actual ''1''` |
| B6 | db2(STANDARD) | `BX'CAFE'` | `values (BX'CAFE')` | `actual ''CAFE''` |
| B7 | mysql | 문자셋 소개자 `_utf8mb4'abc'` | `values (_utf8mb4'abc')` | `actual ''abc''` |
| C1 | clickhouse(STANDARD) | 배열 리터럴 `[1, 2, 3]`, `[]` | `values ([1, 2, 3])`, `select [1, 2, 3] as a` | `unexpected '['` |
| C2 | clickhouse(STANDARD) | 배열 첨자 `a[1]` | `select a[1] from t` | `expect end of statement, actual '['` |
| D1 | cubrid(STANDARD) | 집합 리터럴 `{1, 2, 3}` | `values ({1, 2, 3})` | `not supported : JDBC escape syntax {..}` |
| D2 | clickhouse(STANDARD) | 맵 리터럴 `{'a': 1}` | `values ({'a': 1})` | 같음 |

`update t set a = … where id = 1` 형태에서도 같은 리터럴이 같은 방식으로 실패한다(A1, B1, B2 확인).

### 3.2 성공 (바뀌면 안 되는 것 — 회귀 확인용)

`DATE '…'`, `TIMESTAMP '…'`(시간대 문자열 포함), `JSON '…'`, `UUID '…'`, `inet '…'`, `INTERVAL '…' YEAR TO MONTH` / `DAY TO SECOND` / `'1 day 2 hours'`, `X'CAFE'` · `x'CAFE'`, `B'1010'` · `b'1010'`, `N'abc'`, `E'a\nb'`, `0xCAFE`(mysql, sqlserver), `ARRAY[1, 2, 3]`, `'…'::timetz`, 튜플 `(1, 'a')`, `BLOB(X'CAFE')`, `XMLPARSE(DOCUMENT '…')`, `CAST (X'CAFE' AS BLOB)`, ClickHouse `alter table t update … where … settings …` / `alter table t delete where …`(DdlStatement).

## 4. 원인 (소스 확인)

`src/main/java/com/daracl/sql/parser/engine/ExpressionParser.java`

- **A (시간 타입 키워드 뒤)** — `parseWordPrimary` 의 `case DATE: case TIME: case TIMESTAMP:` 는 **바로 다음 토큰이 문자열일 때만** 타입 리터럴로 본다(약 822 ~ 831행). `WITH TIME ZONE` / `WITHOUT TIME ZONE` / `(n)` 이 사이에 오면 타입 리터럴이 아니라고 보고 이름으로 처리한 뒤 실패한다.
- **B (타입 이름 목록)** — `단어 '문자열'` 은 이름이 고정 목록에 있을 때만 타입 리터럴이다(58행 `TYPED_LITERALS = UUID, JSON, JSONB, INET, CIDR, BYTEA, XML`, 872 ~ 877행). `TIMETZ`, `DATETIME`, `POINT`, `GEOMETRY`, `BX`, `_utf8mb4` 등은 목록에 없다. 스키마가 붙은 이름(`a.b '…'`)도 처리하지 않는다.
- **C (대괄호)** — 배열은 `ARRAY[ … ]` 만 처리한다(832 ~ 839행). 식의 시작 위치에 오는 `[` 와, 식 뒤의 첨자 `[ … ]` 는 일반 방언에서 처리하지 않는다. SQLSERVER 는 `[이름]` 이 인용 식별자(`SqlFeature.BRACKET_IDENTIFIER`)라 구분이 필요하다.
- **D (중괄호)** — 식의 시작 위치에 오는 `{` 는 무조건 `unsupported("JDBC escape syntax {..}")` 다(738 ~ 739행).

행 번호는 0.0.7 소스 기준이다. 작업 전에 다시 확인한다.

## 5. 작업 내용

### 5.1 필수

1. **A — 시간 타입 리터럴의 수식어**
   `DATE` / `TIME` / `TIMESTAMP` 뒤에 다음이 오고 그 뒤가 문자열이면 타입 리터럴(`SqlLiteral.Kind.TYPED_STRING`)로 해석한다.
   - `( 숫자 )` 정밀도(선택)
   - `WITH TIME ZONE`, `WITHOUT TIME ZONE`, `WITH LOCAL TIME ZONE`(선택)
   - 두 가지가 함께 오는 `TIMESTAMP(3) WITH TIME ZONE '…'`
   리터럴의 원문은 지금처럼 타입 이름부터 문자열 끝까지(`textBetween(start, p)`)를 담는다.
   주의: `time`, `timestamp`, `date` 는 컬럼 이름으로도 쓰인다. **뒤에 문자열이 확정될 때만** 리터럴로 보고, 아니면 기존 경로로 돌아가야 한다(예: `select time with …` 같은 입력이 지금과 다르게 해석되면 안 된다). 앞을 미리 보고(lookahead) 판단하고 토큰을 소비한 뒤 되돌리지 않는다.

2. **B — 타입 이름 문자열 리터럴 확장**
   - 이름 목록에 추가: `TIMETZ`, `TIMESTAMPTZ`, `TIMESTAMPLTZ`, `DATETIME`, `DATETIMETZ`, `DATETIMELTZ`, `GEOMETRY`, `GEOGRAPHY`, `POINT`, `LINE`, `LSEG`, `BOX`, `PATH`, `POLYGON`, `CIRCLE`, `MACADDR`, `MACADDR8`, `BIT`, `VARBIT`, `MONEY`, `TSVECTOR`, `TSQUERY`, `BX`.
   - POSTGRESQL 방언은 목록을 쓰지 않고 **`식별자 '문자열'` 전체**를 타입 리터럴로 볼 수 있는지 검토한다(PostgreSQL 문법이 `type 'string'` 을 모든 타입에 허용한다). 스키마가 붙은 이름(`pg_catalog.int4 '1'`)도 포함한다.
     이 방식이 기존 해석(별칭 없는 연속 식 등)과 충돌하면 목록 방식으로 두고 사유를 보고한다.
   - MYSQL / MARIADB 방언: `_문자셋'문자열'`(밑줄로 시작하는 단어 + 문자열)을 문자열 리터럴로 본다. 뒤의 `COLLATE …` 는 지금 처리 방식을 따른다.
   - 목록에 넣은 이름은 예약어로 만들지 않는다. `select point from t`, `select datetime, bit from t` 처럼 **컬럼 이름으로 쓴 문장이 지금처럼 해석**되어야 한다.

3. **C — 대괄호 배열 리터럴과 첨자**
   - `SqlFeature.BRACKET_IDENTIFIER` 가 **없는** 방언에서, 식의 시작 위치에 오는 `[` 를 배열 리터럴(`SqlListExpression.Kind.ARRAY`)로 해석한다. 빈 배열 `[]`, 중첩 `[[1, 2], [3]]` 을 포함한다.
   - 같은 조건에서 식 뒤의 `[식]` 을 첨자 접근으로 해석한다(`a[1]`, `a[1][2]`, `f(x)[1]`). PostgreSQL 의 범위 첨자 `a[1:2]` 도 받는다. 이미 있는 AST 노드로 표현할 수 있으면 그것을 쓰고, 없으면 새 노드를 추가하되 Visitor 와 불변성 테스트(`AstImmutabilityTest`)를 함께 맞춘다.
   - SQLSERVER 는 동작이 바뀌지 않아야 한다(`[dbo].[t]`, `select [a] from [t]`).

4. **D — 중괄호 리터럴**
   식의 시작 위치에 오는 `{` 를 다음 순서로 구분한다.
   - `{call …}`, `{? = call …}`, `{d '…'}`, `{t '…'}`, `{ts '…'}`, `{fn …}`, `{oj …}`, `{escape '…'}` → 지금과 같은 처리(지원하는 것은 그대로, 나머지는 지금의 `unsupported` 유지).
   - 그 밖 → 집합 / 맵 리터럴. `{식, 식, …}`(CUBRID 집합), `{식: 식, …}`(ClickHouse 맵), 빈 `{}`.
   - 동적 SQL 의 `#{name}`, `{{if}}` 는 파서에 오기 전에 `com.daracl.sql.dynamic` 이 처리하므로 대상이 아니다. 단, dynamic 테스트가 그대로 통과해야 한다.

### 5.2 함께 맞출 것

- 리터럴 안의 **파라미터 · 테이블 · 컬럼 추출 결과가 달라지지 않아야 한다.** 타입 리터럴의 문자열 내용에서는 아무것도 추출하지 않는다. 배열 / 집합 / 맵 / 첨자 안의 식에 있는 `?`, 컬럼 참조는 추출 대상이다.
- 문장 종류 판별과 문장 분리가 3.1 의 모든 문장에서 정상이어야 한다(`insert` → InsertStatement, `update` → UpdateStatement, 여러 문장은 문장 수만큼).
- 조회 전용 검사 등 기존 분석 기능(`analysis/`)의 결과가 기존 문장에서 바뀌지 않아야 한다.

### 5.3 하지 않는 것

- 새 방언(`CUBRID`, `CLICKHOUSE` 등)을 추가하지 않는다. 필요하다고 판단되면 구현하지 말고 먼저 보고한다(VarSQL 의 `SQLParserUtils.getDialectName` 과 함께 바꿔야 한다).
- 포맷터(`daracl-sql-formatter`)와 npm `@daracl/sql-parser` 는 고치지 않는다.
- 기존 공개 API 의 시그니처를 바꾸지 않는다.

## 6. 테스트

`src/test/java/com/daracl/sql/parser/` 에 추가한다(기존 타입 리터럴 테스트는 `ExtendedSyntaxTest` 217행 근처).

1. **3.1 의 모든 문장**이 해당 dbType 으로 파싱되고, 문장 종류가 맞는지(insert / update / select) 확인한다. `insert` 와 `update` 두 형태 모두 넣는다.
2. 리터럴 노드 확인: A · B 는 `SqlLiteral.Kind.TYPED_STRING` 이고 원문이 입력과 같다. C · D 는 항목 수가 맞다.
3. **3.2 의 모든 문장**이 지금과 같은 결과인지 확인한다(회귀).
4. 이름 충돌: `select time, date, timestamp, point, datetime, bit, box, path, line, money from t` / `select t.point from t` / `select [a] from [dbo].[t]`(sqlserver) / `{call p(?)}` 가 지금과 같이 해석된다.
5. 여러 문장: `insert into t values (TIMETZ '10:20:30+09'); update t set a = [1, 2] where id = 1; select {1, 2}` 이 3문장으로 나뉜다.
6. 파라미터: `insert into t values (TIMETZ '10:20:30+09', ?, [?, ?])` 의 파라미터가 3개다.
7. `.\gradlew.bat test` 전체 통과(parser + dynamic). 새 `-Xlint` 경고 0.

## 7. 성능

`ExpressionParser` 의 기본 식 해석(핫패스)을 고치므로 대상 저장소 `AGENTS.md` 의 "성능 측정과 판정 기준"을 따른다.

- `scripts/measure-performance.ps1` 로 수정 전 커밋(`-BaselineRef`)과 비교한다. 최소 `parserBenchmark`, `fullBenchmark`.
- 회귀 한도: 호출 시간 +10%, 처리량 -10%, 할당량 +5% 와 +64 B/op 동시 초과. 넘으면 완료로 보고하지 않는다.
- 타입 이름 검사는 다음 토큰이 문자열일 때만 하도록 순서를 두어, 일반 식별자 경로에 비용이 늘지 않게 한다.

## 8. 산출물과 완료 조건

| 산출물 | 내용 |
| --- | --- |
| 소스 변경 | `com.daracl.sql.parser` (+ 테스트) |
| 버전 | `build.gradle` `version` 을 `0.0.8` 로 올린다 |
| jar | `.\gradlew.bat build` → `build/libs/daracl-sql-parser-0.0.8.jar` (+ sources) |
| 보고 | 고친 항목(A1 ~ D2 별 결과), 고치지 못한 항목과 사유, 테스트 수 · 결과, 성능 측정 결과(원시 로그 위치) |

완료 조건: 3.1 의 15개 항목이 모두 파싱되고, 3.2 와 기존 테스트가 통과하며, 성능 회귀가 없다.
고치지 못한 항목은 통과한 것으로 적지 않는다.

## 9. VarSQL 반영 (jar 를 받은 뒤, VarSQL 저장소에서)

1. `backend/libs/daracl-sql-parser-0.0.7.jar` 를 `0.0.8` 로 교체한다(`varsql-core/build.gradle` 은 `libs/*.jar` 를 통째로 읽으므로 **옛 jar 를 반드시 지운다**. 두 버전이 함께 있으면 안 된다). 의존성 변경이므로 사용자 확인 후 한다.
2. 백엔드 전체 테스트: `./gradlew test --offline -q -I ../.github/ci-tests.gradle` (현재 404건 통과가 기준).
3. SQL 편집기 재확인: H2, PostgreSQL, CUBRID, HSQLDB, ClickHouse 에서 전 타입 테이블 입력 · 수정 · 삭제를 다시 돌리고, 서버 로그에 `SQLParserUtils@parseResponseResult` 의 `parse :` ERROR 가 0건인지 확인한다(2026-12-26 재테스트에서는 7건).
4. `SQLUtils.dmlKeyword`(파서 실패 시 첫 단어로 결과 메시지를 만드는 보완)는 다른 미지원 구문을 위해 남겨 둔다.

## 부록 — 재현 방법

대상 저장소에서 아래 형태의 테스트로 재현한다(JDK 만 필요).

```java
// 실패 : SqlParserException "syntax error, expect ), actual 'WITH' …"
SqlParserUtils.parseStatements("insert into t (a) values (TIME WITH TIME ZONE '10:20:30+09:00')", "h2");
SqlParserUtils.parseStatements("insert into t (a) values (TIMETZ '10:20:30+09')", "postgresql");
SqlParserUtils.parseStatements("insert into t (a) values (DATETIME '2026-01-02 10:20:30.123')", "cubrid");
SqlParserUtils.parseStatements("insert into t (a) values ([1, 2, 3])", "clickhouse");
SqlParserUtils.parseStatements("insert into t (a) values ({1, 2, 3})", "cubrid");
```

측정에 쓴 66개 문장과 결과 원본은 VarSQL 쪽 `backend/build/tmp-logs/probe/parse-cases.txt`, `parse-result.txt`, 실행 프로그램은 같은 폴더의 `ParseProbe.java` 다(빌드 폴더라 지워질 수 있다. 문장은 3절 표에 모두 옮겨 적었다).

## 10. 수행 결과 (2026-12-26)

### 10.1 daracl-sql-parser 0.0.8 (Java)

- 변경: `engine/ExpressionParser.java`(A ~ D), `lexer/SqlLexer.java`(값 바로 뒤의 `:` 는 파라미터 시작이 아니라 구분자), `ast/expr/SqlListExpression.java`(`Kind.SET`, `Kind.MAP` 추가), `build.gradle`(0.0.8), 새 테스트 `VendorLiteralTest`(8건).
- 3.1 의 15개 항목 모두 해석된다. 측정 66문장 : 0.0.7 실패 31 → 0.0.8 실패 0.
- 테스트 : 전체 1092건 통과(기존 1084 + 새 8). `-Xlint` 경고는 JDK 21 로 빌드할 때 나오는 기존 1건(`SqlLiteral` this-escape)뿐이다.
- 지시서와 다르게 한 것
  - B : `VENDOR_TYPED_LITERALS`(TIMETZ, DATETIME, POINT …)는 MySQL / MariaDB / SQL Server 방언에서 쓰지 않는다. 이 방언은 `select point 'p'` 가 문자열 별칭이라 충돌한다. `_utf8mb4'…'` 는 문자셋 이름으로 시작할 때만 받는다.
  - C : 첨자는 새 노드 없이 `SqlBinaryExpression`(연산자 `[]`, 범위는 `:`)으로 표현했다.
  - 한계 : `a[:2]`, `a[i:j]` 처럼 값이 아닌 것 바로 뒤에 붙여 쓴 `:이름` 은 파라미터와 구분할 수 없어, 경량 파라미터 추출(`getParameters`)에는 파라미터로 잡힌다. 띄어 쓰면(`a[i : j]`) 범위다.
- 성능 : `scripts/measure-performance.ps1`(기준 HEAD, JDK 17 / 21, 5회) `parser` · `full` · `stability` 묶음.
  할당량은 전 시나리오 범위 내, 시간 회귀 판정 0건. **단, 시간 / 처리량은 전 시나리오가 "변동 큼 — 판정 보류"** 다(같은 PC 에서 VarSQL 테스트 서버와 Docker 가 떠 있었다). 통과로 보지 않는다. 조용한 환경에서 다시 재야 한다.
  원시 로그 : 대상 저장소 `.benchmark/vendor-literal-20261226`, `.benchmark/vendor-literal-20261226-stability`.
- 산출물 : `build/libs/daracl-sql-parser-0.0.8.jar`(+ sources). VarSQL `backend/libs` 반영(9절)은 아직 하지 않았다.

### 10.2 @daracl/sql-parser (npm, `F:\09.opensource\daracl\ui-sql-parser`)

- 같은 66문장으로 재 보니 34건이 실패했다(Java 쪽 실패에 더해 `JSON '…'`, `UUID '…'`, `inet '…'`, H2 `ARRAY[…]`, `XMLPARSE(DOCUMENT '…')`). 이 파서는 편집기 자동완성에 쓰이고, 커서 앞에 오류가 있으면 어림 모드(`recovered`)로 떨어진다.
- 변경: `src/parser/Parser.ts`(시간 타입 수식어, 타입 이름 리터럴, `{키: 값}`, `xmlparse(document …)`), `src/dialect/builtin/standard.ts`(`arraySyntax`, `collectionLiteral` 켬), `mysql` · `oracle` · `sqlserver`(둘 다 끔), `h2` · `postgresql`(`collectionLiteral` 끔), `test/grammar.test.ts`(6건 추가).
- 결과 : 66문장 실패 0. jest 53건 통과, `lint` · `typecheck` 통과. 새 `SqlFeature` 이름은 만들지 않았다.
- 공개 동작 변화 : `standard`(과 이를 그대로 물려받는 방언)에서 `[…]`, `이름[n]`, `{…}` 가 문법 오류가 아니게 됐다.
- 하지 않은 것 : 버전 올림, `build`, 배포, VarSQL `frontend/vendor` tgz 교체.

### 10.3 VarSQL 반영 (2026-12-26)

- `backend/libs/daracl-sql-parser-0.0.7.jar` 를 지우고 `0.0.8` 을 넣었다. war 의 `WEB-INF/lib` 에 0.0.8 만 들어간 것을 확인했다.
- 백엔드 전체 테스트 404건 통과.
- SQL 편집기 재확인(H2, PostgreSQL, CUBRID, HSQLDB, ClickHouse — 하나씩 기동 / 정지) : 모두 문제 0건, 서버 로그의 `parse :` ERROR 7건 → 0건.
- 릴리스 `backend/build/release/varsql-2.3.0.zip` 재생성. `frontend/vendor` 의 `@daracl/sql-parser` tgz 는 바꾸지 않았다(편집기 자동완성 쪽 개선은 아직 VarSQL 에 들어가지 않았다).

### 10.4 방언 추가 (2026-12-26)

5.3 의 "새 방언을 추가하지 않는다" 는 사용자 요청으로 바뀌었다.

- **daracl-sql-parser 0.0.9 (Java)** : `SqlDialectType` 에 `CUBRID`, `DB2`, `DERBY`, `HSQLDB`, `SQLITE`, `FIREBIRD`, `CLICKHOUSE`, `ALTIBASE` 추가(`of(name)` 이 VarSQL 의 DB 종류 이름을 그대로 받는다). 새 `SqlFeature` 는 없고 기존 기능의 조합이다. 테스트 `AddedDialectTest` 5건, 전체 1097건 통과. 성능은 다시 재지 않았다.
- **@daracl/sql-parser 0.1.7 (npm)** : `db2`, `derby`, `hsqldb`, `sqlite`, `firebird`, `clickhouse`, `altibase` 방언 파일 추가(문법 기능 + 함수 · 자료형 · 시작 키워드 후보). jest 58건, lint, typecheck 통과. 기존 테스트의 "새 방언 등록" 예제 id(`db2`, `altibase`)는 기본 방언과 겹쳐 `informix`, `goldilocks` 로 바꿨다.
- 알려진 한계 : Firebird 의 `FIRST n SKIP m` / `ROWS n`, DB 고유 문(SQLite `PRAGMA` 등)은 해석하지 않는다. ClickHouse 는 함수 · 자료형 이름이 대소문자를 구분해(`toInt32`, `String`) 후보 목록에 넣지 못했다. Altibase 는 라이선스가 없어 실제 DB 로 확인하지 못했다.
- **VarSQL 반영** : `backend/libs/daracl-sql-parser-0.0.10.jar`, `frontend/vendor/daracl-sql-parser-0.1.8.tgz`. 백엔드 404건, 프런트 456건 통과. SQL 편집기 재확인(CUBRID, DB2, Derby, HSQLDB, SQLite, Firebird, ClickHouse) 모두 문제 0건, 파싱 오류 로그 0건.
- **DB2 SQL PL 본문(0.0.10)** : `create procedure … language sql begin …; end` 를 본문 안의 `;` 에서 나눠 `end` 를 별도 문장으로 읽던 문제를 고쳤다. DB2 방언은 절차형 객체(프로시저 · 함수 · 트리거) 본문을 MySQL 과 같은 블록 읽기로 처리한다(`SqlStatementParser.sqlPlBlock`, 새 `SqlFeature` 없음). 테스트 1099건 통과.
- **npm 파서 DB2 블록(0.1.8)** : 문장 나누기(`splitStatements`, `statementAt`)가 DB2 방언에서 `create procedure / function / trigger` 와 `begin` 복합문을 한 문장으로 읽는다(`end if`, `end while`, `case … end` 는 블록 끝이 아니다). 새 `SqlFeature` 없이 방언 id 로 판별하므로 DB2 를 상속한 사용자 방언에는 적용되지 않는다. jest 62건 통과.

### 10.5 Altibase 실제 DB 확인과 전체 화면 테스트에서 나온 수정 (2026-12-26)

Altibase 무료판 이미지(`altibase/a_plus_edition`)로 실제 DB 를 띄워 확인하면서 고친 것. 파서 버전은 그대로(0.0.9 / 0.1.7, 아직 배포 전)다.

- **Java / npm 공통** : Altibase 타입 값 `BYTE'..'`, `VARBYTE'..'`, `NIBBLE'..'`(+ `BIT`, `VARBIT`), SQL Server 타입의 정적 메서드 `geometry::STGeomFromText(..)`, `hierarchyid::GetRoot()`.
- **Java** : Altibase PSM 블록(`create procedure .. as begin .. end;`)을 PL/SQL 블록과 같이 읽는다(`PLSQL_BLOCK`, `SLASH_SEPARATOR`). SQL Server 는 호출 결과 뒤의 메서드(`.STBuffer(1)`)도 읽는다. 테스트 1098건 통과.
- **npm** : jest 58건, lint, typecheck 통과.
- **VarSQL** : `AltibaseDataTypeFactory` 에 고유 타입 읽기 추가 — 조회가 `Cannot convert the column data type from SQL BINARY to BinaryStream` 로 실패하던 것(GEOMETRY 컬럼)을 고쳤고, BYTE / VARBYTE / NIBBLE 은 16진 글자, BIT / VARBIT 은 비트 문자열, DATE 는 시분초까지 보여 준다.
- **확인** : 백엔드 405건, 프런트 456건, 화면 입력 테스트(Playwright) 26건 통과. SQL 편집기 전 타입 입력 · 수정 · 삭제 14개 DB(H2, Oracle, PostgreSQL, MySQL, MariaDB, SQL Server, CUBRID, DB2, Derby, HSQLDB, SQLite, Firebird, ClickHouse, Altibase) 모두 문제 0건, 파싱 오류 로그 0건. 자동완성 후보 화면 확인 9건(SQLite, Altibase, H2) 통과.
