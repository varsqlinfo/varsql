# VarSQL

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | **中文**

基于 Web 的 SQL 工具 (web sql tool)

# site
<https://varsql.com/>

<p>
<img src="docs/images/varsql-main.gif" alt="VarSQL"/>
</p>


# 简介

VarSQL 是一款基于 Web 的 SQL 工具。在服务器上安装一次,团队成员即可通过浏览器查询和管理数据库,并可按用户分配数据库权限。

- 浏览器中的 SQL 工作界面:编辑器、结果表格、对象浏览、查看 DDL、导出数据
- 支持的数据库:Oracle, MySQL, MariaDB, PostgreSQL, SQL Server, DB2 等
- 用户、用户组以及按数据库的权限管理
- SQL 执行日志与统计,取消正在执行的 SQL
- 按计划执行的数据备份、DDL 备份、SQL Task、数据 Mig Task
- 自身数据保存在内置 H2 中,无需额外准备即可开始使用
- 许可证:Apache License 2.0

# 开发环境

| 项目 | 版本 |
|---|---|
| Java | 21 |
| Gradle | 8.14.4 (使用 wrapper,无需单独安装) |
| Spring Boot | 3.5.16 (Jakarta, Servlet 6) |
| Lombok | 1.18.38 |
| Node.js | 20.19 及以上 或 22.12 及以上 |
| pnpm | 12.28.0 |
| 前端 | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| 部署 | 可执行的 war(`java -jar`) 或 Tomcat 10.1 及以上 |

# 目录结构

```
varsql
├─ backend    Gradle 根目录 (varsql-core, varsql-web)
├─ frontend   React 前端
├─ docs       分析 / 迁移文档
└─ Dockerfile
```

# 运行方法

## 1. 后端

```bash
cd backend

# 构建 war (如果存在 frontend/dist,前端也会一起打进 war)
./gradlew :varsql-web:bootWar

# 运行
java -Dfile.encoding=UTF-8 -jar varsql-web/build/libs/varsql2.0.0.war --server.port=12345 --server.servlet.context-path=/varsql
```

- 在 Windows 命令提示符中使用 `gradlew.bat :varsql-web:bootWar`。
- 在 Git Bash 中,为避免 `/varsql` 被转换成 Windows 路径,请在 `java` 前加上 `MSYS_NO_PATHCONV=1`。
- 配置和元数据库保存在安装路径中。默认是用户主目录下的 `.varsql`,可用 `-Dcom.varsql.resource.root=路径` 修改。开发时请单独指定,以免与生产数据混在一起。
- 首次运行会出现安装界面。设置管理员账号和示例数据库后,重新启动服务器。
- 如需连同前端一次性构建 war:`./gradlew :varsql-web:bootWar -PwithFrontend` (需要 pnpm)。
- 测试:`./gradlew test`

## 2. 前端 (开发服务器)

```bash
cd frontend
pnpm install
pnpm dev
```

- 地址:<http://localhost:5334/varsql/app/>
- API 请求会代理到后端(`http://localhost:12345`)。如果后端地址不同,用 `VITE_PROXY_TARGET=http://localhost:端口 pnpm dev` 指定。
- 构建:`pnpm build` (输出在 `frontend/dist`),检查:`pnpm typecheck`, `pnpm lint`, `pnpm test`

## 3. 访问

| 运行方式 | 地址 |
|---|---|
| war (包含前端) | <http://localhost:12345/varsql/app/> |
| 前端开发服务器 | <http://localhost:5334/varsql/app/> |

# IDE

## STS / Eclipse

- 将 `backend` 目录作为 **Existing Gradle Project** 导入。
- Gradle 使用 wrapper(8.14.4)。如果出现 `Using dependency catalogs requires the activation of the matching feature preview` 错误,请在项目 Properties → Gradle 中选择 **Gradle wrapper**,然后执行 Refresh Gradle Project。
- 启动 Gradle 的 JDK 必须是 17 及以上。必要时在同一界面的 Java home 中指定 JDK 21 的路径。
- 在 IDE 中安装 Lombok。

## VS Code

- 扩展:Spring Boot Extension Pack (Spring Boot Tools, Spring Boot Dashboard), Lombok
- `backend` 作为 Gradle 项目打开,`frontend` 作为 React 项目打开。

# 发布包 (可执行)

从 GitHub 的 Releases 下载。无需单独安装 Tomcat(war 中自带 Web 服务器)。每个版本会上传三个文件。

| 文件 | 说明 |
| --- | --- |
| `varsql-<版本>.zip` | VarSQL + 启动脚本。解压后即可运行 |
| `varsql-<版本>-<平台>-jre.zip` / `.tar.gz` | 内容相同,另外在 `jre` 目录中带有 Java 运行时(Eclipse Temurin 21 JRE),无需另外安装 Java。平台: `windows-x64`(zip)、`linux-x64`、`linux-aarch64`、`macos-x64`、`macos-aarch64`(tar.gz) |
| `varsql-<版本>.war` | 仅 war。用 `java -jar` 启动,或以 `varsql.war` 放入现有 Tomcat 10.1 及以上的 `webapps` |
| `varsql-<版本>.sha256` | 以上两个文件的校验和 |

## 运行

需要 Java 21 及以上。名称带 `-jre` 的发行包已包含 Java(`jre` 目录,许可证和源码位置见 `licenses/JRE-NOTICE.txt`)。

```
varsql-<版本>/
├─ app/varsql.war     VarSQL (JDBC 驱动 jar 也放在此目录)
├─ bin/start.bat, .sh 启动
├─ bin/startBg.bat    后台启动(Windows)
├─ bin/stop.bat, .sh  停止(先把内部数据库写入磁盘再结束。请避免强制终止)
├─ bin/env.bat, .sh   配置(Java 路径、安装路径、端口、JVM 选项)
├─ varsql-home/       安装路径(配置、内部数据库、上传文件、日志)。首次运行时创建
├─ README.txt
├─ LICENSE.txt        VarSQL 许可证(Apache License 2.0)
└─ THIRD-PARTY-LICENSES.txt, licenses/   第三方软件和字体的许可证 (修改依赖后用 `node deploy/licenses/gen-third-party.mjs` 重新生成)
```

```
- 启动
bin\start.bat             (Windows。停止用 bin\stop.bat 或在此窗口按 Ctrl+C)
bin\startBg.bat           (Windows。无窗口后台运行,停止用 bin\stop.bat。注销后会停止)
bin/start.sh              (Linux。后台运行,停止用 bin/stop.sh)
bin/start.sh run          (Linux。在当前终端运行,停止按 Ctrl+C)

- 访问 (首次会出现安装界面)
http://127.0.0.1:12345/varsql/
```

配置在 `bin/env.bat`(Windows) / `bin/env.sh`(Linux) 中进行。

| 名称 | 说明 |
| --- | --- |
| `VARSQL_JAVA_HOME` | 安装了 Java 21 及以上的目录。留空则使用 `jre` 目录(`-jre` 发行包)中的 Java,其次是 `JAVA_HOME`,再次是 `PATH` 中的 `java` |
| `VARSQL_HOME` | 安装路径。留空则为发布包目录下的 `varsql-home` |
| `VARSQL_PORT` | 端口。默认 `12345` |
| `VARSQL_JAVA_OPTS` | JVM 选项。默认 `-Xms512m -Xmx2g` |

- 启动时会检查 Java 版本。如果出现 `Java 21 or later is required`,请安装 Java 21 及以上,并把该目录写入 `VARSQL_JAVA_HOME`。
- 访问路径(`/varsql`)不能修改。
- 升级到新版本时:停止 VarSQL 并备份 `varsql-home`,然后用新的文件替换 `app/varsql.war` 和 `bin` 中的 start / stop 脚本(`bin/env.*`、`varsql-home` 以及放在 `app` 中的驱动 jar 保持不变)。

## 制作发布版本 (维护者)

由 `.github/workflows/release.yml` 完成。

1. 提高 `backend/gradle/libs.versions.toml` 中的 `varsql` 版本。
2. 推送到 `master`(GitHub)。如果还没有 `v<版本>` 标签,工作流会执行以下操作。
   - 后端测试 → 构建前端 + war → 与启动脚本打包并创建 `v<版本>` 发布
   - 构建 Docker 镜像并以 `varsql/app:<版本>`、`varsql/app:latest` 推送到 Docker Hub
3. 如果版本没有变化(标签已存在),则不会发布。只修改其他库版本的提交不受影响。

仓库设置(Settings > Secrets and variables > Actions):

| 名称 | 类型 | 说明 |
| --- | --- | --- |
| `DOCKERHUB_USERNAME` | secret | Docker Hub 账号 |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token |
| `DOCKER_IMAGE` | variable(可选) | 镜像名称。未设置时为 `varsql/app` |

- 也可以在 Actions 选项卡中手动运行 `release` 工作流(用 `skip_tests` 跳过后端测试)。
- 如果发布成功但只有镜像推送失败,请重新运行工作流。发布会被跳过,只有当 Docker Hub 上没有该版本的镜像时,才会用 `v<版本>` 标签的源码构建镜像。
- 使用开发电脑固定路径的测试在 CI 中被排除(`.github/ci-tests.gradle`)。

## 在本机制作发布包

```
cd backend
gradlew releaseZip                      # 构建前端 → war → build/release/varsql-<版本>.zip
gradlew releaseZip -PskipFrontend       # 跳过前端构建,使用现有的 frontend/dist
gradlew releaseJre                      # 为所有平台生成带 JRE 的发行包 (JRE 版本固定在 deploy/jre/jre.json,校验 SHA-256)
gradlew releaseJreWindowsX64            # 只生成一个平台 (LinuxX64, LinuxAarch64, MacosX64, MacosAarch64)
gradlew releaseAll                      # releaseZip + releaseJre
```

- 启动脚本和配置文件的原件在 `deploy/boot` 中。

## 部署到本机的 Tomcat

```
cd backend
gradlew deployTomcat                    # 构建前端 → war → {tomcatHome}/webapps/varsql.war
gradlew deployTomcat -PskipFrontend     # 跳过前端构建,使用现有的 frontend/dist
gradlew deployTomcat -PtomcatHome=<Tomcat 路径> -PvarsqlHome=<安装路径>
```

- `tomcatHome` 的默认值在 `backend/gradle.properties` 中。安装路径的默认值是 Tomcat 目录旁边的 `varsql-home`。
- Tomcat 正在运行时会失败。请先用 `bin/shutdown` 停止后再执行。
- `bin/setenv.bat` · `setenv.sh` 只在不存在时创建(不会覆盖你自己修改的内容)。

# Docker

```
- 拉取镜像 (指定版本用 varsql/app:<版本>)
docker pull varsql/app:latest

- 运行镜像 (配置、内部数据库、上传文件保留在 varsql-data 卷中)
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app

- 网页访问 (首次会出现安装界面)
http://localhost:12312/varsql/app/
```

## 数据

- 数据保存在容器的 `/usr/local/tomcat/resources` 中。需要像上面那样挂载命名卷(或宿主机目录),这样删除容器或换成新版本镜像后仍可继续使用。
- 如果省略 `-v`,每个容器都会创建匿名卷,新容器会从安装界面重新开始。
- 日志也保存在同一卷的 `logs` 目录中。控制台输出用 `docker logs varsql-app` 查看。
- 镜像不单独包含 Tomcat,而是用 `java -jar` 运行。数据路径和端口(8080)与之前的 Tomcat 镜像相同,因此原有的卷和运行命令可以照常使用。

```
- 放在宿主机目录
docker run -d --privileged --name=varsql-app -p 12312:8080 -v /data/varsql:/usr/local/tomcat/resources varsql/app

- 备份 (先停止容器)
docker stop varsql-app
docker run --rm -v varsql-data:/data -v "$(pwd)":/backup alpine tar czf /backup/varsql-data.tgz -C /data .
docker start varsql-app
```

## 升级到新版本

```
docker pull varsql/app:latest
docker rm -f varsql-app
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 配置

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `JAVA_OPTS` | `-Xms512m -Xmx1024m` | 内存等 JVM 选项 |
| `VARSQL_HOME` | `/usr/local/tomcat/resources` | 安装路径。修改时需同时修改卷的路径 |
| `VARSQL_PORT` | `8080` | 容器内的端口。修改后需同时调整 `-p` 后面的值 |

- 不再使用 `CATALINA_OPTS`(那是 Tomcat 镜像时的设置)。JVM 选项请写在 `JAVA_OPTS` 中。

```
docker run -d --name=varsql-app -p 12312:8080 -e JAVA_OPTS="-Xms1g -Xmx2g" -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 自行构建镜像

在仓库根目录执行 (构建前端 → 构建 war → Java 21 运行镜像)。

```
docker build -t varsql/app:latest .
```

# 选择元数据库

在安装界面的“站点设置”步骤中,选择用于保存 VarSQL 自身数据(用户、连接信息等)的数据库。默认是 H2(内置),无需额外准备。

| 类型 | JDBC URL 示例 |
| --- | --- |
| MySQL | `jdbc:mysql://localhost:3306/varsql` |
| MariaDB | `jdbc:mariadb://localhost:3306/varsql` |
| Oracle | `jdbc:oracle:thin:@localhost:1521/ORCLPDB1` |
| SQL Server | `jdbc:sqlserver://localhost:1433;databaseName=varsql;encrypt=false` |
| PostgreSQL | `jdbc:postgresql://localhost:5432/varsql` |
| CUBRID | `jdbc:cubrid:localhost:33000:varsql:::?charset=UTF-8` |

- 请提前准备好空的数据库(schema)以及可以创建表和序列的账号。
- H2 以外的 JDBC 驱动不包含在 war 中。在安装界面选择数据库后可以上传驱动 jar(无需重启服务器即可继续安装)。
  - 上传的 jar 保存在安装路径的 `jdbcDriver/meta` 中,每次启动服务器时从那里加载(Docker 中保留在数据卷里)。
  - 只接受包含所选数据库驱动类的 jar(每个文件 50MB,一次最多 5 个)。安装完成后不能再上传。
  - 安装之前无需登录即可上传,上传的 jar 会在服务器上执行。请在启动服务器后立即完成安装,不要把尚未安装的服务器暴露到外部。
- 也可以自行放置。把驱动 jar 放到以下位置后启动服务器。
  - 发布包:`app` 目录(与 `varsql.war` 相同的位置)
  - Docker:容器的 `/opt/varsql/app` (例如 `-v /data/drivers/postgresql.jar:/opt/varsql/app/postgresql.jar`)
  - 部署到 Tomcat 时:Tomcat 的 `lib`
- 对于 H2 以外的数据库,脚本只在 H2 兼容模式下运行过。尚未在真实数据库上验证,因此在用于生产之前请先通过试安装确认。

# 从已有安装(1.x)升级

元数据库(H2)已升级到 2.5.252,因此 1.x 创建的 `varsql.mv.db` 无法直接打开。升级前请备份安装路径,并按照 `docs/08-BOOT3-MIGRATION-LOG.md` 中的 H2 迁移步骤操作。

## 赞助 (Sponsors & Backers)

[![通过 GitHub Sponsors 赞助 VarSQL](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/varsqlinfo)

赞助款用于 VarSQL 的持续开发、保持与多种数据库的兼容、修复缺陷以及改进 AI 功能。

### 🏆 Gold / Enterprise Sponsors ($500/月)

_欢迎在 [GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 成为第一位 Gold 赞助商!_

### 🏢 Bronze / Startup Sponsors ($200/月)

_欢迎在 [GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 成为第一位 Bronze 赞助商!_

### 🚀 Pro Contributors ($50/月)

_欢迎在 [GitHub Sponsors](https://github.com/sponsors/varsqlinfo) 成为第一位 Pro 贡献者!_

完整的赞助者名单见 [BACKERS.md](./BACKERS.md)。
