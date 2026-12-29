# VarSQL

[English](README.md) | **한국어** | [日本語](README.ja.md) | [中文](README.zh.md)

웹 기반 SQL 도구 (web sql tool)

# site
<https://varsql.com/>

<p>
<img src="docs/images/varsql-main.gif" alt="VarSQL"/>
</p>


# 소개

VarSQL 은 웹 기반 SQL 도구입니다. 서버에 한 번 설치하면 팀원들이 브라우저에서 DB 를 조회하고 관리할 수 있고, 사용자별로 DB 권한을 줄 수 있습니다.

- 브라우저 SQL 작업 화면: 편집기, 결과 그리드, 객체 탐색, DDL 보기, 데이터 내보내기
- 지원 DB: Oracle, MySQL, MariaDB, PostgreSQL, SQL Server, DB2 등
- 사용자 · 그룹 · DB 별 권한 관리
- SQL 실행 로그와 통계, 실행 중인 SQL 취소
- 일정에 따른 데이터 백업, DDL 백업, SQL Task, 데이터 Mig Task
- 자체 데이터는 내장 H2 에 저장하므로 따로 준비할 것 없이 바로 시작할 수 있습니다
- 라이선스: Apache License 2.0

# 개발환경

| 구분 | 버전 |
|---|---|
| Java | 21 |
| Gradle | 8.14.4 (wrapper 사용, 따로 설치하지 않는다) |
| Spring Boot | 3.5.16 (Jakarta, Servlet 6) |
| Lombok | 1.18.38 |
| Node.js | 20.19 이상 또는 22.12 이상 |
| pnpm | 12.28.0 |
| 화면 | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| 배포 | 실행 가능한 war(`java -jar`) 또는 Tomcat 10.1 이상 |

# 폴더 구조

```
varsql
├─ backend    Gradle 루트 (varsql-core, varsql-web)
├─ frontend   React 화면
├─ docs       분석 / 전환 문서
└─ Dockerfile
```

# 실행 방법

## 1. 백엔드

```bash
cd backend

# war 만들기 (frontend/dist 가 있으면 화면도 war 에 함께 들어간다)
./gradlew :varsql-web:bootWar

# 실행
java -Dfile.encoding=UTF-8 -jar varsql-web/build/libs/varsql2.0.0.war --server.port=12345 --server.servlet.context-path=/varsql
```

- Windows 명령 프롬프트에서는 `gradlew.bat :varsql-web:bootWar` 로 실행한다.
- Git Bash 에서는 `/varsql` 이 Windows 경로로 바뀌지 않도록 `java` 앞에 `MSYS_NO_PATHCONV=1` 을 붙인다.
- 설정과 메타 DB 는 설치 경로에 저장된다. 기본은 사용자 홈의 `.varsql` 이고, `-Dcom.varsql.resource.root=경로` 로 바꿀 수 있다. 개발할 때는 운영 데이터와 섞이지 않게 따로 지정한다.
- 처음 실행하면 설치 화면이 뜬다. 관리자 계정과 예제 DB 를 설정한 뒤 서버를 다시 띄운다.
- 화면까지 한 번에 묶어서 war 를 만들려면 `./gradlew :varsql-web:bootWar -PwithFrontend` (pnpm 필요).
- 테스트: `./gradlew test`

## 2. 화면 (개발 서버)

```bash
cd frontend
pnpm install
pnpm dev
```

- 주소: <http://localhost:5334/varsql/app/>
- API 요청은 백엔드(`http://localhost:12345`)로 프록시한다. 백엔드 주소가 다르면 `VITE_PROXY_TARGET=http://localhost:포트 pnpm dev` 로 지정한다.
- 빌드: `pnpm build` (결과는 `frontend/dist`), 검사: `pnpm typecheck`, `pnpm lint`, `pnpm test`

## 3. 접속

| 실행 방식 | 주소 |
|---|---|
| war (화면 포함) | <http://localhost:12345/varsql/app/> |
| 화면 개발 서버 | <http://localhost:5334/varsql/app/> |

# IDE

## STS / Eclipse

- `backend` 폴더를 **Existing Gradle Project** 로 가져온다.
- Gradle 은 wrapper(8.14.4)를 쓴다. `Using dependency catalogs requires the activation of the matching feature preview` 오류가 나면 프로젝트 Properties → Gradle 에서 **Gradle wrapper** 를 선택하고 Refresh Gradle Project 를 한다.
- Gradle 을 띄우는 JDK 는 17 이상이어야 한다. 필요하면 같은 화면의 Java home 에 JDK 21 경로를 지정한다.
- Lombok 을 IDE 에 설치한다.

## VS Code

- 확장: Spring Boot Extension Pack (Spring Boot Tools, Spring Boot Dashboard), Lombok
- `backend` 는 Gradle 프로젝트, `frontend` 는 React 프로젝트로 연다.

# 릴리스 배포판 (실행형)

GitHub 의 Releases 에서 받는다. Tomcat 을 따로 설치하지 않는다(war 안에 웹 서버가 들어 있다). 릴리스마다 세 파일이 올라간다.

| 파일 | 내용 |
| --- | --- |
| `varsql-<버전>.zip` | VarSQL + 기동 스크립트. 압축을 풀어 바로 실행한다 |
| `varsql-<버전>-<플랫폼>-jre.zip` / `.tar.gz` | 같은 내용에 Java 런타임(Eclipse Temurin 21 JRE)을 `jre` 폴더로 넣은 것. Java 를 따로 설치하지 않아도 된다. 플랫폼: `windows-x64`(zip), `linux-x64`, `linux-aarch64`, `macos-x64`, `macos-aarch64`(tar.gz) |
| `varsql-<버전>.war` | war 만. `java -jar` 로 띄우거나, 쓰던 Tomcat 10.1 이상의 `webapps` 에 `varsql.war` 로 넣는다 |
| `varsql-<버전>.sha256` | 위 두 파일의 체크섬 |

## 실행

Java 21 이상이 필요하다. 이름에 `-jre` 가 붙은 배포판에는 Java 가 들어 있다(`jre` 폴더. 라이선스와 소스 위치는 `licenses/JRE-NOTICE.txt`).

```
varsql-<버전>/
├─ app/varsql.war     VarSQL (JDBC 드라이버 jar 도 이 폴더에 넣는다)
├─ bin/start.bat, .sh 기동
├─ bin/startBg.bat    기동(Windows, 백그라운드)
├─ bin/stop.bat, .sh  종료(내부 DB 를 디스크에 쓴 뒤 끝낸다. 강제 종료는 피한다)
├─ bin/env.bat, .sh   설정(Java 경로, 설치 경로, 포트, JVM 옵션)
├─ varsql-home/       설치 경로(설정, 내부 DB, 업로드 파일, 로그). 처음 실행할 때 만들어진다
├─ README.txt
├─ LICENSE.txt        VarSQL 라이선스(Apache License 2.0)
└─ THIRD-PARTY-LICENSES.txt, licenses/   제3자 소프트웨어 · 글꼴 라이선스 (의존성을 바꾸면 `node deploy/licenses/gen-third-party.mjs` 로 다시 만든다)
```

```
- 시작
bin\start.bat             (Windows. 종료는 bin\stop.bat 또는 이 창에서 Ctrl+C)
bin\startBg.bat           (Windows. 창 없이 백그라운드 실행, 종료는 bin\stop.bat. 로그아웃하면 내려간다)
bin/start.sh              (Linux. 백그라운드 실행, 종료는 bin/stop.sh)
bin/start.sh run          (Linux. 이 터미널에서 실행, 종료는 Ctrl+C)

- 접속 (처음에는 설치 화면이 나온다)
http://127.0.0.1:12345/varsql/
```

설정은 `bin/env.bat`(Windows) / `bin/env.sh`(Linux) 에서 한다.

| 이름 | 내용 |
| --- | --- |
| `VARSQL_JAVA_HOME` | Java 21 이상이 설치된 폴더. 비우면 `jre` 폴더(`-jre` 배포판)의 Java, 그다음 `JAVA_HOME`, 그다음 `PATH` 의 `java` 를 쓴다 |
| `VARSQL_HOME` | 설치 경로. 비우면 배포판 폴더의 `varsql-home` |
| `VARSQL_PORT` | 포트. 기본 `12345` |
| `VARSQL_JAVA_OPTS` | JVM 옵션. 기본 `-Xms512m -Xmx2g` |

- 기동할 때 Java 버전을 확인한다. `Java 21 or later is required` 가 나오면 Java 21 이상을 설치하고 `VARSQL_JAVA_HOME` 에 그 폴더를 적는다.
- 접속 경로(`/varsql`)는 바꿀 수 없다.
- 새 버전으로 바꿀 때: VarSQL 을 멈추고 `varsql-home` 을 백업한 뒤, `app/varsql.war` 와 `bin` 의 start / stop 스크립트를 새 것으로 바꾼다(`bin/env.*`, `varsql-home`, `app` 에 넣은 드라이버 jar 는 그대로 둔다).

## 릴리스 만들기 (관리자)

`.github/workflows/release.yml` 이 한다.

1. `backend/gradle/libs.versions.toml` 의 `varsql` 버전을 올린다.
2. `master` 에 올린다(GitHub). `v<버전>` 태그가 아직 없으면 워크플로가 다음을 한다.
   - 백엔드 테스트 → 화면 + war 빌드 → 기동 스크립트와 묶어 `v<버전>` 릴리스 생성
   - Docker 이미지를 만들어 Docker Hub 에 `varsql/app:<버전>`, `varsql/app:latest` 로 올린다
3. 버전이 그대로면(태그가 이미 있으면) 릴리스하지 않는다. 다른 라이브러리 버전만 바꾼 커밋은 영향이 없다.

저장소 설정(Settings > Secrets and variables > Actions):

| 이름 | 종류 | 내용 |
| --- | --- | --- |
| `DOCKERHUB_USERNAME` | secret | Docker Hub 계정 |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token |
| `DOCKER_IMAGE` | variable(선택) | 이미지 이름. 없으면 `varsql/app` |

- Actions 탭에서 `release` 워크플로를 직접 실행할 수도 있다(`skip_tests` 로 백엔드 테스트를 건너뛴다).
- 릴리스는 됐는데 이미지 올리기만 실패했으면 워크플로를 다시 실행한다. 릴리스는 건너뛰고, Docker Hub 에 그 버전 이미지가 없을 때만 `v<버전>` 태그의 소스로 이미지를 만든다.
- 개발 PC 의 고정 경로를 쓰는 테스트는 CI 에서 뺀다(`.github/ci-tests.gradle`).

## 내 PC 에서 배포판 만들기

```
cd backend
gradlew releaseZip                      # 화면 빌드 → war → build/release/varsql-<버전>.zip
gradlew releaseZip -PskipFrontend       # 화면 빌드를 건너뛰고 지금 있는 frontend/dist 를 쓴다
gradlew releaseJre                      # JRE 포함 배포판을 모든 플랫폼용으로 만든다 (JRE 빌드는 deploy/jre/jre.json 에 고정, SHA-256 확인)
gradlew releaseJreWindowsX64            # 한 플랫폼만 (LinuxX64, LinuxAarch64, MacosX64, MacosAarch64)
gradlew releaseAll                      # releaseZip + releaseJre
```

- 기동 스크립트와 설정 파일의 원본은 `deploy/boot` 에 있다.

## 내 PC 의 Tomcat 에 배포

```
cd backend
gradlew deployTomcat                    # 화면 빌드 → war → {tomcatHome}/webapps/varsql.war
gradlew deployTomcat -PskipFrontend     # 화면 빌드를 건너뛰고 지금 있는 frontend/dist 를 쓴다
gradlew deployTomcat -PtomcatHome=<Tomcat 경로> -PvarsqlHome=<설치 경로>
```

- `tomcatHome` 기본값은 `backend/gradle.properties` 에 있다. 설치 경로 기본값은 Tomcat 폴더 옆의 `varsql-home` 이다.
- Tomcat 이 떠 있으면 실패한다. `bin/shutdown` 으로 멈춘 뒤 실행한다.
- `bin/setenv.bat` · `setenv.sh` 는 없을 때만 만든다(직접 고친 내용을 덮어쓰지 않는다).

# 도커

```
- 도커 내려받기 (특정 버전은 varsql/app:<버전>)
docker pull varsql/app:latest

- 이미지 실행 (설정 · 내부 DB · 업로드 파일은 varsql-data 볼륨에 남는다)
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app

- 웹 뷰 (처음에는 설치 화면이 나온다)
http://localhost:12312/varsql/app/
```

## 데이터

- 데이터는 컨테이너의 `/usr/local/tomcat/resources` 에 쌓인다. 위와 같이 이름 있는 볼륨(또는 호스트 폴더)을 연결해야 컨테이너를 지우거나 새 버전 이미지로 바꿔도 이어서 쓸 수 있다.
- `-v` 를 빼면 컨테이너마다 익명 볼륨이 만들어져, 새 컨테이너에서는 설치 화면부터 다시 나온다.
- 로그도 같은 볼륨의 `logs` 폴더에 쌓인다. 콘솔 출력은 `docker logs varsql-app` 으로 본다.
- 이미지는 Tomcat 을 따로 두지 않고 `java -jar` 로 실행한다. 데이터 경로와 포트(8080)는 Tomcat 이미지 때와 같아서, 쓰던 볼륨과 실행 명령을 그대로 쓸 수 있다.

```
- 호스트 폴더에 두기
docker run -d --privileged --name=varsql-app -p 12312:8080 -v /data/varsql:/usr/local/tomcat/resources varsql/app

- 백업 (컨테이너를 멈춘 뒤)
docker stop varsql-app
docker run --rm -v varsql-data:/data -v "$(pwd)":/backup alpine tar czf /backup/varsql-data.tgz -C /data .
docker start varsql-app
```

## 새 버전으로 바꾸기

```
docker pull varsql/app:latest
docker rm -f varsql-app
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 설정

| 환경 변수 | 기본값 | 내용 |
| --- | --- | --- |
| `JAVA_OPTS` | `-Xms512m -Xmx1024m` | 메모리 등 JVM 옵션 |
| `VARSQL_HOME` | `/usr/local/tomcat/resources` | 설치 경로. 바꾸려면 볼륨 경로도 함께 바꾼다 |
| `VARSQL_PORT` | `8080` | 컨테이너 안의 포트. 바꾸면 `-p` 의 뒤쪽 값도 맞춘다 |

- `CATALINA_OPTS` 는 더 이상 쓰지 않는다(Tomcat 이미지 때의 설정). JVM 옵션은 `JAVA_OPTS` 에 적는다.

```
docker run -d --name=varsql-app -p 12312:8080 -e JAVA_OPTS="-Xms1g -Xmx2g" -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 이미지 직접 만들기

저장소 루트에서 실행한다 (화면 빌드 → war 빌드 → Java 21 실행 이미지).

```
docker build -t varsql/app:latest .
```

# 메타 DB 선택

설치 화면의 "사이트 설정" 단계에서 VarSQL 자체 데이터(사용자, 접속 정보 등)를 저장할 DB 를 고른다. 기본은 H2(내장)이고 따로 준비할 것이 없다.

| 종류 | JDBC URL 예 |
| --- | --- |
| MySQL | `jdbc:mysql://localhost:3306/varsql` |
| MariaDB | `jdbc:mariadb://localhost:3306/varsql` |
| Oracle | `jdbc:oracle:thin:@localhost:1521/ORCLPDB1` |
| SQL Server | `jdbc:sqlserver://localhost:1433;databaseName=varsql;encrypt=false` |
| PostgreSQL | `jdbc:postgresql://localhost:5432/varsql` |
| CUBRID | `jdbc:cubrid:localhost:33000:varsql:::?charset=UTF-8` |

- 비어 있는 DB(스키마)와 테이블 · 시퀀스를 만들 수 있는 계정을 미리 준비한다.
- H2 밖의 JDBC 드라이버는 war 에 들어 있지 않다. 설치 화면에서 DB 를 고르면 드라이버 jar 를 올릴 수 있다(서버를 다시 시작하지 않고 이어서 설치한다).
  - 올린 jar 는 설치 경로의 `jdbcDriver/meta` 에 저장되고, 서버를 띄울 때마다 거기서 읽는다(도커는 데이터 볼륨에 남는다).
  - 고른 DB 의 드라이버 클래스가 들어 있는 jar 만 받는다(파일당 50MB, 한 번에 5개까지). 설치가 끝나면 올릴 수 없다.
  - 설치 전에는 로그인 없이 올릴 수 있고 올린 jar 는 서버에서 실행된다. 서버를 띄운 뒤 바로 설치하고, 설치 전의 서버를 외부에 열어 두지 않는다.
- 직접 넣을 수도 있다. 드라이버 jar 를 아래 위치에 넣고 서버를 시작한다.
  - 릴리스 배포판: `app` 폴더(`varsql.war` 와 같은 곳)
  - 도커: 컨테이너의 `/opt/varsql/app` (예: `-v /data/drivers/postgresql.jar:/opt/varsql/app/postgresql.jar`)
  - Tomcat 에 올렸을 때: Tomcat 의 `lib`
- H2 밖의 DB 는 스크립트를 H2 호환 모드에서만 실행해 보았다. 실제 DB 에서는 아직 검증하지 못했으므로 운영에 쓰기 전에 시험 설치로 확인한다.

# 기존 설치(1.x)에서 올릴 때

메타 DB(H2)가 2.5.252 로 올라가서 1.x 에서 만든 `varsql.mv.db` 는 바로 열리지 않는다. 올리기 전에 설치 경로를 백업하고 `docs/08-BOOT3-MIGRATION-LOG.md` 의 H2 이전 절차를 따른다.

## 후원 (Sponsors & Backers)

[![GitHub Sponsors 로 VarSQL 후원하기](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/varsqlinfo)

후원금은 VarSQL 의 지속적인 개발, 여러 DB 와의 호환성 유지, 버그 수정, AI 기능 개선에 쓴다.

### 🏆 Gold / Enterprise Sponsors ($500/월)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 에서 첫 번째 Gold 후원사가 되어 주세요!_

### 🏢 Bronze / Startup Sponsors ($200/월)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 에서 첫 번째 Bronze 후원사가 되어 주세요!_

### 🚀 Pro Contributors ($50/월)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 에서 첫 번째 Pro 기여자가 되어 주세요!_

전체 후원자 명단은 [BACKERS.md](./BACKERS.md) 에 있다.
