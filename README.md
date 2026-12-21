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

# 도커

```
- 도커 내려받기
docker pull varsql/app:latest

- 이미지 실행.
docker run -d --privileged --name=varsql-app -p 12312:8080 varsql/app

- 웹 뷰
http://localhost:12312/varsql/app/
```

직접 이미지를 만들 때는 저장소 루트에서 실행한다 (화면 빌드 → war 빌드 → Tomcat 10.1 / JDK 21).

```
docker build -t varsql/app:latest .
```

# 기존 설치(1.x)에서 올릴 때

메타 DB(H2)가 2.5.252 로 올라가서 1.x 에서 만든 `varsql.mv.db` 는 바로 열리지 않는다. 올리기 전에 설치 경로를 백업하고 `docs/08-BOOT3-MIGRATION-LOG.md` 의 H2 이전 절차를 따른다.

## Star History

<a href="https://star-history.com/#varsqlinfo/varsql&Date">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=varsqlinfo/varsql&type=Date" />
    <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=varsqlinfo/varsql&type=Date" />
  </picture>
</a>