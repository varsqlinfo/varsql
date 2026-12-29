# VarSQL

**English** | [한국어](README.ko.md) | [日本語](README.ja.md) | [中文](README.zh.md)

Web-based SQL tool (web sql tool)

# site
<https://varsql.com/>

<p>
<img src="docs/images/varsql-main.gif" alt="VarSQL"/>
</p>


# Introduction

VarSQL is a web-based SQL tool. Install it once on a server and your team can query and manage databases from a browser, with per-user database permissions.

- SQL workspace in the browser: editor, result grid, object browser, DDL view, data export
- Supported databases: Oracle, MySQL, MariaDB, PostgreSQL, SQL Server, DB2, and more
- User, group and per-database permission management
- SQL execution logs and statistics, cancel running SQL
- Scheduled data backup, DDL backup, SQL tasks and data migration tasks
- Ships with an embedded H2 database for its own data, so nothing else is required to start
- License: Apache License 2.0

# Development environment

| Item | Version |
|---|---|
| Java | 21 |
| Gradle | 8.14.4 (use the wrapper; no separate install) |
| Spring Boot | 3.5.16 (Jakarta, Servlet 6) |
| Lombok | 1.18.38 |
| Node.js | 20.19 or later, or 22.12 or later |
| pnpm | 12.28.0 |
| Frontend | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| Deployment | Executable war (`java -jar`) or Tomcat 10.1 or later |

# Folder structure

```
varsql
├─ backend    Gradle root (varsql-core, varsql-web)
├─ frontend   React frontend
├─ docs       Analysis / migration documents
└─ Dockerfile
```

# How to run

## 1. Backend

```bash
cd backend

# Build the war (if frontend/dist exists, the frontend is packaged into the war as well)
./gradlew :varsql-web:bootWar

# Run
java -Dfile.encoding=UTF-8 -jar varsql-web/build/libs/varsql2.0.0.war --server.port=12345 --server.servlet.context-path=/varsql
```

- On the Windows command prompt, run `gradlew.bat :varsql-web:bootWar`.
- In Git Bash, put `MSYS_NO_PATHCONV=1` before `java` so that `/varsql` is not converted to a Windows path.
- Settings and the meta database are stored in the install path. The default is `.varsql` in the user home, and it can be changed with `-Dcom.varsql.resource.root=<path>`. During development, use a separate path so it does not mix with production data.
- The setup screen appears on first start. Set the admin account and the sample database, then restart the server.
- To build the war together with the frontend in one step: `./gradlew :varsql-web:bootWar -PwithFrontend` (requires pnpm).
- Tests: `./gradlew test`

## 2. Frontend (dev server)

```bash
cd frontend
pnpm install
pnpm dev
```

- Address: <http://localhost:5334/varsql/app/>
- API requests are proxied to the backend (`http://localhost:12345`). If the backend address is different, set it with `VITE_PROXY_TARGET=http://localhost:<port> pnpm dev`.
- Build: `pnpm build` (output in `frontend/dist`), checks: `pnpm typecheck`, `pnpm lint`, `pnpm test`

## 3. Access

| How it runs | Address |
|---|---|
| war (frontend included) | <http://localhost:12345/varsql/app/> |
| Frontend dev server | <http://localhost:5334/varsql/app/> |

# IDE

## STS / Eclipse

- Import the `backend` folder as an **Existing Gradle Project**.
- Gradle uses the wrapper (8.14.4). If you see `Using dependency catalogs requires the activation of the matching feature preview`, choose **Gradle wrapper** in project Properties → Gradle and run Refresh Gradle Project.
- The JDK that launches Gradle must be 17 or later. If needed, set the JDK 21 path as Java home on the same screen.
- Install Lombok in the IDE.

## VS Code

- Extensions: Spring Boot Extension Pack (Spring Boot Tools, Spring Boot Dashboard), Lombok
- Open `backend` as a Gradle project and `frontend` as a React project.

# Release distribution (executable)

Download it from GitHub Releases. No separate Tomcat is needed (the web server is inside the war). Each release has three files.

| File | Description |
| --- | --- |
| `varsql-<version>.zip` | VarSQL + start scripts. Unzip and run |
| `varsql-<version>-<platform>-jre.zip` / `.tar.gz` | The same, with a Java runtime (Eclipse Temurin 21 JRE) in the `jre` folder. No Java installation needed. Platforms: `windows-x64` (zip), `linux-x64`, `linux-aarch64`, `macos-x64`, `macos-aarch64` (tar.gz) |
| `varsql-<version>.war` | The war only. Run with `java -jar`, or put it into `webapps` of your Tomcat 10.1 or later as `varsql.war` |
| `varsql-<version>.sha256` | Checksums of the two files above |

## Run

Java 21 or later is required. The packages with `-jre` in the name include it (`jre` folder; its license and source are in `licenses/JRE-NOTICE.txt`).

```
varsql-<version>/
├─ app/varsql.war     VarSQL (put JDBC driver jars in this folder too)
├─ bin/start.bat, .sh Start
├─ bin/startBg.bat    Start in the background (Windows)
├─ bin/stop.bat, .sh  Stop (writes the internal database to disk before exiting; avoid killing the process)
├─ bin/env.bat, .sh   Settings (Java path, install path, port, JVM options)
├─ varsql-home/       Install path (settings, internal database, uploaded files, logs). Created on first start
├─ README.txt
├─ LICENSE.txt        VarSQL license (Apache License 2.0)
└─ THIRD-PARTY-LICENSES.txt, licenses/   Third-party software and font licenses (regenerate with `node deploy/licenses/gen-third-party.mjs` after changing dependencies)
```

```
- Start
bin\start.bat             (Windows. Stop with bin\stop.bat or Ctrl+C in this window)
bin\startBg.bat           (Windows. Runs in the background with no window; stop with bin\stop.bat. Stops when you sign out)
bin/start.sh              (Linux. Runs in the background; stop with bin/stop.sh)
bin/start.sh run          (Linux. Runs in this terminal; stop with Ctrl+C)

- Open (the setup screen appears on first start)
http://127.0.0.1:12345/varsql/
```

Settings are in `bin/env.bat` (Windows) / `bin/env.sh` (Linux).

| Name | Description |
| --- | --- |
| `VARSQL_JAVA_HOME` | Folder where Java 21 or later is installed. If empty, the bundled `jre` folder (packages with `-jre`) is used, then `JAVA_HOME`, then `java` on `PATH` |
| `VARSQL_HOME` | Install path. If empty, `varsql-home` in the distribution folder |
| `VARSQL_PORT` | Port. Default `12345` |
| `VARSQL_JAVA_OPTS` | JVM options. Default `-Xms512m -Xmx2g` |

- The Java version is checked at start. If you see `Java 21 or later is required`, install Java 21 or later and set that folder in `VARSQL_JAVA_HOME`.
- The context path (`/varsql`) cannot be changed.
- To upgrade: stop VarSQL, back up `varsql-home`, then replace `app/varsql.war` and the start / stop scripts in `bin` with the new ones (keep `bin/env.*`, `varsql-home`, and the driver jars you put in `app`).

## Making a release (maintainers)

`.github/workflows/release.yml` does it.

1. Raise the `varsql` version in `backend/gradle/libs.versions.toml`.
2. Push to `master` (GitHub). If the `v<version>` tag does not exist yet, the workflow does the following.
   - Backend tests → frontend + war build → bundle with the start scripts and create the `v<version>` release
   - Build the Docker image and push it to Docker Hub as `varsql/app:<version>` and `varsql/app:latest`
3. If the version is unchanged (the tag already exists), nothing is released. Commits that only change other library versions have no effect.

Repository settings (Settings > Secrets and variables > Actions):

| Name | Kind | Description |
| --- | --- | --- |
| `DOCKERHUB_USERNAME` | secret | Docker Hub account |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token |
| `DOCKER_IMAGE` | variable (optional) | Image name. `varsql/app` if not set |

- You can also run the `release` workflow manually from the Actions tab (`skip_tests` skips the backend tests).
- If the release succeeded but only the image push failed, run the workflow again. The release is skipped, and the image is built from the `v<version>` tag only when Docker Hub does not have that version yet.
- Tests that depend on fixed paths of the development PC are excluded in CI (`.github/ci-tests.gradle`).

## Building the distribution on your PC

```
cd backend
gradlew releaseZip                      # frontend build → war → build/release/varsql-<version>.zip
gradlew releaseZip -PskipFrontend       # skip the frontend build and use the existing frontend/dist
gradlew releaseJre                      # packages with a JRE for every platform (JRE build pinned in deploy/jre/jre.json, SHA-256 checked)
gradlew releaseJreWindowsX64            # one platform only (LinuxX64, LinuxAarch64, MacosX64, MacosAarch64)
gradlew releaseAll                      # releaseZip + releaseJre
```

- The originals of the start scripts and setting files are in `deploy/boot`.

## Deploying to Tomcat on your PC

```
cd backend
gradlew deployTomcat                    # frontend build → war → {tomcatHome}/webapps/varsql.war
gradlew deployTomcat -PskipFrontend     # skip the frontend build and use the existing frontend/dist
gradlew deployTomcat -PtomcatHome=<Tomcat path> -PvarsqlHome=<install path>
```

- The default of `tomcatHome` is in `backend/gradle.properties`. The default install path is `varsql-home` next to the Tomcat folder.
- It fails while Tomcat is running. Stop it with `bin/shutdown` first.
- `bin/setenv.bat` · `setenv.sh` are created only when missing (your own edits are not overwritten).

# Docker

```
- Pull the image (use varsql/app:<version> for a specific release)
docker pull varsql/app:latest

- Run (settings, internal database and uploaded files stay in the varsql-data volume)
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app

- Open in a browser (the setup screen appears on first start)
http://localhost:12312/varsql/app/
```

## Data

- All data is stored in `/usr/local/tomcat/resources` inside the container. Mount a named volume (or a host folder) there as above so the data survives removing the container or moving to a newer image.
- Without `-v`, each container gets an anonymous volume and a new container starts from the setup screen again.
- Logs are written to the `logs` folder of the same volume. Console output: `docker logs varsql-app`.
- The image does not include a separate Tomcat; it runs with `java -jar`. The data path and port (8080) are the same as the older Tomcat-based image, so existing volumes and run commands keep working.

```
- Use a host folder
docker run -d --privileged --name=varsql-app -p 12312:8080 -v /data/varsql:/usr/local/tomcat/resources varsql/app

- Back up (stop the container first)
docker stop varsql-app
docker run --rm -v varsql-data:/data -v "$(pwd)":/backup alpine tar czf /backup/varsql-data.tgz -C /data .
docker start varsql-app
```

## Upgrading

```
docker pull varsql/app:latest
docker rm -f varsql-app
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## Configuration

| Environment variable | Default | Description |
| --- | --- | --- |
| `JAVA_OPTS` | `-Xms512m -Xmx1024m` | JVM options such as memory |
| `VARSQL_HOME` | `/usr/local/tomcat/resources` | Install path. Change the volume path together |
| `VARSQL_PORT` | `8080` | Port inside the container. If changed, match the right side of `-p` |

- `CATALINA_OPTS` is no longer used (it belonged to the Tomcat-based image). Put JVM options in `JAVA_OPTS`.

```
docker run -d --name=varsql-app -p 12312:8080 -e JAVA_OPTS="-Xms1g -Xmx2g" -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## Building the image yourself

Run from the repository root (frontend build → war build → Java 21 runtime image).

```
docker build -t varsql/app:latest .
```

# Choosing the meta database

In the "Site settings" step of the setup screen, choose the database that stores VarSQL's own data (users, connection info and so on). The default is H2 (embedded) and needs no preparation.

| Type | JDBC URL example |
| --- | --- |
| MySQL | `jdbc:mysql://localhost:3306/varsql` |
| MariaDB | `jdbc:mariadb://localhost:3306/varsql` |
| Oracle | `jdbc:oracle:thin:@localhost:1521/ORCLPDB1` |
| SQL Server | `jdbc:sqlserver://localhost:1433;databaseName=varsql;encrypt=false` |
| PostgreSQL | `jdbc:postgresql://localhost:5432/varsql` |
| CUBRID | `jdbc:cubrid:localhost:33000:varsql:::?charset=UTF-8` |

- Prepare an empty database (schema) and an account that can create tables and sequences in advance.
- JDBC drivers other than H2 are not included in the war. After choosing the database on the setup screen you can upload the driver jar (setup continues without restarting the server).
  - Uploaded jars are stored in `jdbcDriver/meta` under the install path and loaded from there every time the server starts (with Docker they stay in the data volume).
  - Only jars that contain the driver class of the chosen database are accepted (50MB per file, up to 5 at a time). Uploading is not possible after setup is finished.
  - Before setup, jars can be uploaded without logging in, and uploaded jars are executed on the server. Finish setup right after starting the server, and do not expose a server that has not been set up to the outside.
- You can also add drivers yourself. Put the driver jar in the location below and start the server.
  - Release distribution: the `app` folder (same place as `varsql.war`)
  - Docker: `/opt/varsql/app` in the container (for example `-v /data/drivers/postgresql.jar:/opt/varsql/app/postgresql.jar`)
  - When deployed to Tomcat: Tomcat's `lib`
- For databases other than H2, the scripts have only been run in H2 compatibility mode. They have not been verified on the real databases yet, so check with a trial installation before using them in production.

# Upgrading from an existing installation (1.x)

The meta database (H2) was upgraded to 2.5.252, so a `varsql.mv.db` created by 1.x cannot be opened directly. Back up the install path before upgrading and follow the H2 migration steps in `docs/08-BOOT3-MIGRATION-LOG.md`.

## Sponsors & Backers

[![Sponsor VarSQL on GitHub Sponsors](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/varsqlinfo)

Sponsorship goes to the ongoing development of VarSQL: keeping it compatible with many databases, fixing bugs, and improving the AI features.

### 🏆 Gold / Enterprise Sponsors ($500/month)

_Become our first Gold Sponsor on [GitHub Sponsors](https://github.com/sponsors/varsqlinfo)!_

### 🏢 Bronze / Startup Sponsors ($200/month)

_Become our first Bronze Sponsor on [GitHub Sponsors](https://github.com/sponsors/varsqlinfo)!_

### 🚀 Pro Contributors ($50/month)

_Become our first Pro Contributor on [GitHub Sponsors](https://github.com/sponsors/varsqlinfo)!_

See the full list of sponsors and backers in [BACKERS.md](./BACKERS.md).
