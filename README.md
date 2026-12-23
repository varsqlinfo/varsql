# varsql
varsql websqltool sqltool 

# site
<https://varsql.com/>

<p>
<img src="https://user-images.githubusercontent.com/46696460/210193661-3fee9240-a83e-4c70-81ba-5acbeabf6a9c.gif"/>
</p>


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

# 릴리스 배포판 (Tomcat 포함)

GitHub 의 Releases 에서 받는다. 릴리스마다 세 파일이 올라간다.

| 파일 | 내용 |
| --- | --- |
| `varsql-<버전>-tomcat.zip` | Tomcat 10.1 + VarSQL. 압축을 풀어 바로 실행한다 |
| `varsql-<버전>.war` | war 만. 이미 쓰는 Tomcat 10.1 이상의 `webapps` 에 `varsql.war` 로 넣는다 |
| `varsql-<버전>.sha256` | 위 두 파일의 체크섬 |

## 실행

Java 21 이상이 필요하다(환경 변수 `JAVA_HOME`).

```
varsql-<버전>/
├─ apache-tomcat/     Tomcat 과 VarSQL(webapps/varsql.war)
├─ varsql-home/       설치 경로(설정, 내부 DB, 업로드 파일). 처음 실행할 때 채워진다
└─ README.txt
```

```
- 시작
apache-tomcat\bin\startup.bat        (Linux: apache-tomcat/bin/startup.sh)

- 접속 (처음에는 설치 화면이 나온다)
http://127.0.0.1:8080/varsql/

- 종료
apache-tomcat\bin\shutdown.bat       (Linux: apache-tomcat/bin/shutdown.sh)
```

- 설치 경로를 다른 곳에 두려면 Tomcat 을 띄우기 전에 환경 변수 `VARSQL_HOME` 을 지정한다. 경로에 공백이 없어야 한다.
- 포트는 `apache-tomcat/conf/server.xml` 의 `Connector port` 에서 바꾼다.
- 새 버전으로 바꿀 때: Tomcat 을 멈추고 `varsql-home` 을 백업한 뒤, `apache-tomcat` 폴더만 새 배포판의 것으로 바꾼다(`varsql-home` 은 그대로 둔다).

## 릴리스 만들기 (관리자)

`.github/workflows/release.yml` 이 한다.

1. `backend/gradle/libs.versions.toml` 의 `varsql` 버전을 올린다.
2. `master` 에 올린다(GitHub). `v<버전>` 태그가 아직 없으면 워크플로가 다음을 한다.
   - 백엔드 테스트 → 화면 + war 빌드 → Tomcat 10.1 에 배포 → 묶어서 `v<버전>` 릴리스 생성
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
- 함께 묶는 Tomcat 버전은 워크플로의 `TOMCAT_VERSION` 에서 바꾼다.
- 개발 PC 의 고정 경로를 쓰는 테스트는 CI 에서 뺀다(`.github/ci-tests.gradle`).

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
- 로그는 `/usr/local/tomcat/logs` 에 쌓인다. 남기려면 볼륨을 하나 더 연결한다(`-v varsql-logs:/usr/local/tomcat/logs`).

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
| `JAVA_OPTS` | `-Xms512m -Xmx1024m` | 메모리 |
| `CATALINA_OPTS` | `-Dfile.encoding=UTF8 -Dcom.varsql.resource.root=/usr/local/tomcat/resources` | 설치 경로를 바꾸려면 `com.varsql.resource.root` 와 볼륨 경로를 함께 바꾼다 |

```
docker run -d --name=varsql-app -p 12312:8080 -e JAVA_OPTS="-Xms1g -Xmx2g" -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 이미지 직접 만들기

저장소 루트에서 실행한다 (화면 빌드 → war 빌드 → Tomcat 10.1 / JDK 21).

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
| Tibero | `jdbc:tibero:thin:@localhost:8629:tibero` |

- 비어 있는 DB(스키마)와 테이블 · 시퀀스를 만들 수 있는 계정을 미리 준비한다.
- H2 밖의 JDBC 드라이버는 war 에 들어 있지 않다. 드라이버 jar 를 서버 클래스 경로(Tomcat 은 `lib`)에 넣고 서버를 시작해야 설치 화면에서 고를 수 있다.
- H2 밖의 DB 는 스크립트를 H2 호환 모드에서만 실행해 보았다. 실제 DB 에서는 아직 검증하지 못했으므로 운영에 쓰기 전에 시험 설치로 확인한다.

# 기존 설치(1.x)에서 올릴 때

메타 DB(H2)가 2.5.252 로 올라가서 1.x 에서 만든 `varsql.mv.db` 는 바로 열리지 않는다. 올리기 전에 설치 경로를 백업하고 `docs/08-BOOT3-MIGRATION-LOG.md` 의 H2 이전 절차를 따른다.

## Star History

<a href="https://star-history.com/#varsqlinfo/varsql&Date">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=varsqlinfo/varsql&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=varsqlinfo/varsql&type=Date" />
  </picture>
</a>