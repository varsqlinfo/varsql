# VarSQL

[English](README.md) | [한국어](README.ko.md) | **日本語** | [中文](README.zh.md)

Web ベースの SQL ツール (web sql tool)

# site
<https://varsql.com/>

<p>
<img src="docs/images/varsql-main.gif" alt="VarSQL"/>
</p>


# 紹介

VarSQL は Web ベースの SQL ツールです。サーバーに一度インストールすれば、チームのメンバーがブラウザから DB を照会・管理でき、ユーザーごとに DB の権限を設定できます。

- ブラウザの SQL 作業画面: エディタ、結果グリッド、オブジェクトブラウザ、DDL 表示、データのエクスポート
- 対応 DB: Oracle, MySQL, MariaDB, PostgreSQL, SQL Server, DB2 など
- ユーザー・グループ・DB ごとの権限管理
- SQL 実行ログと統計、実行中の SQL のキャンセル
- スケジュールによるデータバックアップ、DDL バックアップ、SQL Task、データ Mig Task
- 自身のデータは内蔵 H2 に保存するため、別途の準備なしですぐに始められます
- ライセンス: Apache License 2.0

# 開発環境

| 区分 | バージョン |
|---|---|
| Java | 21 |
| Gradle | 8.14.4 (wrapper を使用。別途インストールしない) |
| Spring Boot | 3.5.16 (Jakarta, Servlet 6) |
| Lombok | 1.18.38 |
| Node.js | 20.19 以上 または 22.12 以上 |
| pnpm | 12.28.0 |
| 画面 | React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4 |
| デプロイ | 実行可能な war(`java -jar`) または Tomcat 10.1 以上 |

# フォルダ構成

```
varsql
├─ backend    Gradle ルート (varsql-core, varsql-web)
├─ frontend   React 画面
├─ docs       分析 / 移行ドキュメント
└─ Dockerfile
```

# 実行方法

## 1. バックエンド

```bash
cd backend

# war を作る (frontend/dist があれば画面も war に一緒に入る)
./gradlew :varsql-web:bootWar

# 実行
java -Dfile.encoding=UTF-8 -jar varsql-web/build/libs/varsql2.0.0.war --server.port=12345 --server.servlet.context-path=/varsql
```

- Windows のコマンドプロンプトでは `gradlew.bat :varsql-web:bootWar` で実行する。
- Git Bash では `/varsql` が Windows のパスに変換されないよう、`java` の前に `MSYS_NO_PATHCONV=1` を付ける。
- 設定とメタ DB はインストールパスに保存される。既定はユーザーホームの `.varsql` で、`-Dcom.varsql.resource.root=パス` で変更できる。開発時は本番データと混ざらないよう別に指定する。
- 初回実行時はセットアップ画面が表示される。管理者アカウントとサンプル DB を設定した後、サーバーを再起動する。
- 画面まで一度にまとめて war を作るには `./gradlew :varsql-web:bootWar -PwithFrontend` (pnpm が必要)。
- テスト: `./gradlew test`

## 2. 画面 (開発サーバー)

```bash
cd frontend
pnpm install
pnpm dev
```

- アドレス: <http://localhost:5334/varsql/app/>
- API リクエストはバックエンド(`http://localhost:12345`)にプロキシする。バックエンドのアドレスが異なる場合は `VITE_PROXY_TARGET=http://localhost:ポート pnpm dev` で指定する。
- ビルド: `pnpm build` (結果は `frontend/dist`)、チェック: `pnpm typecheck`, `pnpm lint`, `pnpm test`

## 3. アクセス

| 実行方式 | アドレス |
|---|---|
| war (画面を含む) | <http://localhost:12345/varsql/app/> |
| 画面の開発サーバー | <http://localhost:5334/varsql/app/> |

# IDE

## STS / Eclipse

- `backend` フォルダを **Existing Gradle Project** として取り込む。
- Gradle は wrapper(8.14.4)を使う。`Using dependency catalogs requires the activation of the matching feature preview` エラーが出たら、プロジェクトの Properties → Gradle で **Gradle wrapper** を選び、Refresh Gradle Project を実行する。
- Gradle を起動する JDK は 17 以上が必要。必要なら同じ画面の Java home に JDK 21 のパスを指定する。
- IDE に Lombok をインストールする。

## VS Code

- 拡張機能: Spring Boot Extension Pack (Spring Boot Tools, Spring Boot Dashboard), Lombok
- `backend` は Gradle プロジェクト、`frontend` は React プロジェクトとして開く。

# リリース配布版 (実行型)

GitHub の Releases からダウンロードする。Tomcat を別途インストールしない(war の中に Web サーバーが入っている)。リリースごとに 3 つのファイルが上がる。

| ファイル | 内容 |
| --- | --- |
| `varsql-<バージョン>.zip` | VarSQL + 起動スクリプト。解凍してすぐに実行する |
| `varsql-<バージョン>-<プラットフォーム>-jre.zip` / `.tar.gz` | 同じ内容に Java ランタイム(Eclipse Temurin 21 JRE)を `jre` フォルダに入れたもの。Java のインストールは不要。プラットフォーム: `windows-x64`(zip)、`linux-x64`、`linux-aarch64`、`macos-x64`、`macos-aarch64`(tar.gz) |
| `varsql-<バージョン>.war` | war のみ。`java -jar` で起動するか、利用中の Tomcat 10.1 以上の `webapps` に `varsql.war` として置く |
| `varsql-<バージョン>.sha256` | 上の 2 ファイルのチェックサム |

## 実行

Java 21 以上が必要。名前に `-jre` が付く配布物には Java が入っている(`jre` フォルダ。ライセンスとソースの場所は `licenses/JRE-NOTICE.txt`)。

```
varsql-<バージョン>/
├─ app/varsql.war     VarSQL (JDBC ドライバ jar もこのフォルダに置く)
├─ bin/start.bat, .sh 起動
├─ bin/startBg.bat    起動(Windows、バックグラウンド)
├─ bin/stop.bat, .sh  停止(内部 DB をディスクに書き出してから終了する。強制終了は避ける)
├─ bin/env.bat, .sh   設定(Java のパス、インストールパス、ポート、JVM オプション)
├─ varsql-home/       インストールパス(設定、内部 DB、アップロードファイル、ログ)。初回実行時に作られる
├─ README.txt
├─ LICENSE.txt        VarSQL ライセンス(Apache License 2.0)
└─ THIRD-PARTY-LICENSES.txt, licenses/   サードパーティソフトウェア・フォントのライセンス (依存関係を変えたら `node deploy/licenses/gen-third-party.mjs` で作り直す)
```

```
- 起動
bin\start.bat             (Windows。停止は bin\stop.bat またはこのウィンドウで Ctrl+C)
bin\startBg.bat           (Windows。ウィンドウなしでバックグラウンド実行、停止は bin\stop.bat。サインアウトすると停止する)
bin/start.sh              (Linux。バックグラウンド実行、停止は bin/stop.sh)
bin/start.sh run          (Linux。このターミナルで実行、停止は Ctrl+C)

- アクセス (最初はセットアップ画面が表示される)
http://127.0.0.1:12345/varsql/
```

設定は `bin/env.bat`(Windows) / `bin/env.sh`(Linux) で行う。

| 名前 | 内容 |
| --- | --- |
| `VARSQL_JAVA_HOME` | Java 21 以上がインストールされたフォルダ。空の場合は `jre` フォルダ(`-jre` 配布物)の Java、次に `JAVA_HOME`、次に `PATH` の `java` を使う |
| `VARSQL_HOME` | インストールパス。空の場合は配布版フォルダの `varsql-home` |
| `VARSQL_PORT` | ポート。既定 `12345` |
| `VARSQL_JAVA_OPTS` | JVM オプション。既定 `-Xms512m -Xmx2g` |

- 起動時に Java のバージョンを確認する。`Java 21 or later is required` と出たら Java 21 以上をインストールし、`VARSQL_JAVA_HOME` にそのフォルダを書く。
- アクセスパス(`/varsql`)は変更できない。
- 新しいバージョンに切り替えるとき: VarSQL を止めて `varsql-home` をバックアップした後、`app/varsql.war` と `bin` の start / stop スクリプトを新しいものに置き換える(`bin/env.*`、`varsql-home`、`app` に置いたドライバ jar はそのままにする)。

## リリースの作成 (管理者)

`.github/workflows/release.yml` が行う。

1. `backend/gradle/libs.versions.toml` の `varsql` バージョンを上げる。
2. `master` に push する(GitHub)。`v<バージョン>` タグがまだなければ、ワークフローが次を行う。
   - バックエンドのテスト → 画面 + war のビルド → 起動スクリプトとまとめて `v<バージョン>` リリースを作成
   - Docker イメージを作り、Docker Hub に `varsql/app:<バージョン>`、`varsql/app:latest` として上げる
3. バージョンがそのまま(タグが既にある)ならリリースしない。他のライブラリのバージョンだけを変えたコミットは影響しない。

リポジトリ設定(Settings > Secrets and variables > Actions):

| 名前 | 種類 | 内容 |
| --- | --- | --- |
| `DOCKERHUB_USERNAME` | secret | Docker Hub アカウント |
| `DOCKERHUB_TOKEN` | secret | Docker Hub access token |
| `DOCKER_IMAGE` | variable(任意) | イメージ名。なければ `varsql/app` |

- Actions タブから `release` ワークフローを直接実行することもできる(`skip_tests` でバックエンドのテストを省略する)。
- リリースはできたがイメージのアップロードだけ失敗した場合は、ワークフローを再実行する。リリースは省略され、Docker Hub にそのバージョンのイメージがないときだけ `v<バージョン>` タグのソースでイメージを作る。
- 開発 PC の固定パスを使うテストは CI から除く(`.github/ci-tests.gradle`)。

## 自分の PC で配布版を作る

```
cd backend
gradlew releaseZip                      # 画面ビルド → war → build/release/varsql-<バージョン>.zip
gradlew releaseZip -PskipFrontend       # 画面ビルドを省略し、今ある frontend/dist を使う
gradlew releaseJre                      # JRE 入りの配布物を全プラットフォーム分作る (JRE ビルドは deploy/jre/jre.json に固定、SHA-256 を確認)
gradlew releaseJreWindowsX64            # 1 つのプラットフォームのみ (LinuxX64, LinuxAarch64, MacosX64, MacosAarch64)
gradlew releaseAll                      # releaseZip + releaseJre
```

- 起動スクリプトと設定ファイルの原本は `deploy/boot` にある。

## 自分の PC の Tomcat にデプロイ

```
cd backend
gradlew deployTomcat                    # 画面ビルド → war → {tomcatHome}/webapps/varsql.war
gradlew deployTomcat -PskipFrontend     # 画面ビルドを省略し、今ある frontend/dist を使う
gradlew deployTomcat -PtomcatHome=<Tomcat のパス> -PvarsqlHome=<インストールパス>
```

- `tomcatHome` の既定値は `backend/gradle.properties` にある。インストールパスの既定値は Tomcat フォルダの隣の `varsql-home`。
- Tomcat が起動していると失敗する。`bin/shutdown` で止めてから実行する。
- `bin/setenv.bat` · `setenv.sh` はないときだけ作る(自分で編集した内容を上書きしない)。

# Docker

```
- イメージの取得 (特定のバージョンは varsql/app:<バージョン>)
docker pull varsql/app:latest

- イメージの実行 (設定・内部 DB・アップロードファイルは varsql-data ボリュームに残る)
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app

- Web 画面 (最初はセットアップ画面が表示される)
http://localhost:12312/varsql/app/
```

## データ

- データはコンテナの `/usr/local/tomcat/resources` に保存される。上のように名前付きボリューム(またはホストのフォルダ)を接続しておくと、コンテナを削除したり新しいバージョンのイメージに替えたりしても引き続き使える。
- `-v` を省くとコンテナごとに匿名ボリュームが作られ、新しいコンテナではセットアップ画面からやり直しになる。
- ログも同じボリュームの `logs` フォルダに保存される。コンソール出力は `docker logs varsql-app` で見る。
- イメージは Tomcat を別に置かず `java -jar` で実行する。データのパスとポート(8080)は Tomcat イメージのときと同じなので、使っていたボリュームと実行コマンドをそのまま使える。

```
- ホストのフォルダに置く
docker run -d --privileged --name=varsql-app -p 12312:8080 -v /data/varsql:/usr/local/tomcat/resources varsql/app

- バックアップ (コンテナを止めてから)
docker stop varsql-app
docker run --rm -v varsql-data:/data -v "$(pwd)":/backup alpine tar czf /backup/varsql-data.tgz -C /data .
docker start varsql-app
```

## 新しいバージョンに切り替える

```
docker pull varsql/app:latest
docker rm -f varsql-app
docker run -d --privileged --name=varsql-app -p 12312:8080 -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## 設定

| 環境変数 | 既定値 | 内容 |
| --- | --- | --- |
| `JAVA_OPTS` | `-Xms512m -Xmx1024m` | メモリなどの JVM オプション |
| `VARSQL_HOME` | `/usr/local/tomcat/resources` | インストールパス。変える場合はボリュームのパスも一緒に変える |
| `VARSQL_PORT` | `8080` | コンテナ内のポート。変えたら `-p` の後ろの値も合わせる |

- `CATALINA_OPTS` はもう使わない(Tomcat イメージのときの設定)。JVM オプションは `JAVA_OPTS` に書く。

```
docker run -d --name=varsql-app -p 12312:8080 -e JAVA_OPTS="-Xms1g -Xmx2g" -v varsql-data:/usr/local/tomcat/resources varsql/app
```

## イメージを自分で作る

リポジトリのルートで実行する (画面ビルド → war ビルド → Java 21 実行イメージ)。

```
docker build -t varsql/app:latest .
```

# メタ DB の選択

セットアップ画面の「サイト設定」ステップで、VarSQL 自身のデータ(ユーザー、接続情報など)を保存する DB を選ぶ。既定は H2(内蔵)で、別途の準備は不要。

| 種類 | JDBC URL の例 |
| --- | --- |
| MySQL | `jdbc:mysql://localhost:3306/varsql` |
| MariaDB | `jdbc:mariadb://localhost:3306/varsql` |
| Oracle | `jdbc:oracle:thin:@localhost:1521/ORCLPDB1` |
| SQL Server | `jdbc:sqlserver://localhost:1433;databaseName=varsql;encrypt=false` |
| PostgreSQL | `jdbc:postgresql://localhost:5432/varsql` |
| CUBRID | `jdbc:cubrid:localhost:33000:varsql:::?charset=UTF-8` |

- 空の DB(スキーマ)と、テーブル・シーケンスを作成できるアカウントをあらかじめ用意する。
- H2 以外の JDBC ドライバは war に含まれていない。セットアップ画面で DB を選ぶとドライバ jar をアップロードできる(サーバーを再起動せずに続けてセットアップする)。
  - アップロードした jar はインストールパスの `jdbcDriver/meta` に保存され、サーバーを起動するたびにそこから読み込まれる(Docker ではデータボリュームに残る)。
  - 選んだ DB のドライバクラスが入っている jar だけを受け付ける(1 ファイル 50MB、一度に 5 個まで)。セットアップが終わるとアップロードできない。
  - セットアップ前はログインなしでアップロードでき、アップロードした jar はサーバーで実行される。サーバーを起動したらすぐにセットアップし、セットアップ前のサーバーを外部に公開しない。
- 自分で置くこともできる。ドライバ jar を下記の場所に置いてサーバーを起動する。
  - リリース配布版: `app` フォルダ(`varsql.war` と同じ場所)
  - Docker: コンテナの `/opt/varsql/app` (例: `-v /data/drivers/postgresql.jar:/opt/varsql/app/postgresql.jar`)
  - Tomcat にデプロイした場合: Tomcat の `lib`
- H2 以外の DB は、スクリプトを H2 の互換モードでのみ実行して確認した。実際の DB ではまだ検証できていないため、本番で使う前に試験インストールで確認する。

# 既存のインストール(1.x)から上げる場合

メタ DB(H2)が 2.5.252 に上がったため、1.x で作った `varsql.mv.db` はそのままでは開けない。上げる前にインストールパスをバックアップし、`docs/08-BOOT3-MIGRATION-LOG.md` の H2 移行手順に従う。

## スポンサー (Sponsors & Backers)

[![GitHub Sponsors で VarSQL を支援する](https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-ea4aaa?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/varsqlinfo)

支援金は VarSQL の継続的な開発、複数 DB との互換性の維持、バグ修正、AI 機能の改善に使う。

### 🏆 Gold / Enterprise Sponsors ($500/月)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) で最初の Gold スポンサーになってください!_

### 🏢 Bronze / Startup Sponsors ($200/月)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) で最初の Bronze スポンサーになってください!_

### 🚀 Pro Contributors ($50/月)

_[GitHub Sponsors](https://github.com/sponsors/varsqlinfo) で最初の Pro コントリビューターになってください!_

スポンサーと支援者の一覧は [BACKERS.md](./BACKERS.md) にある。
