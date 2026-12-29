#!/bin/sh
# ---------------------------------------------------------------------------
# Start VarSQL (Linux / macOS). Settings are in env.sh (same folder).
#   bin/start.sh        start in the background (stop with bin/stop.sh)
#   bin/start.sh run    run in this terminal (stop with Ctrl+C)
# ---------------------------------------------------------------------------
# BASE : the folder above bin (it has app and varsql-home)
BASE=$(cd "$(dirname "$0")/.." && pwd)
REQUIRED_JAVA=21
PID_FILE="$BASE/bin/varsql.pid"

[ -f "$BASE/bin/env.sh" ] && . "$BASE/bin/env.sh"

VARSQL_PORT=${VARSQL_PORT:-12345}
VARSQL_JAVA_OPTS=${VARSQL_JAVA_OPTS:--Xms512m -Xmx2g}
VARSQL_HOME=${VARSQL_HOME:-$BASE/varsql-home}

java_help() {
  echo "[VarSQL] Install Java $REQUIRED_JAVA or later (or use the VarSQL package that includes a JRE), then open bin/env.sh and set its folder:"
  echo "[VarSQL]     VARSQL_JAVA_HOME=/path/to/jdk-21"
  exit 1
}

# --- find java : VARSQL_JAVA_HOME > bundled runtime (jre folder) > JAVA_HOME > PATH
JAVA_EXE=java
JAVA_FROM=PATH
if [ -n "$JAVA_HOME" ]; then
  JAVA_EXE="$JAVA_HOME/bin/java"
  JAVA_FROM=JAVA_HOME
fi
# the package with a JRE has it in the jre folder (macOS keeps it under Contents/Home)
if [ -x "$BASE/jre/bin/java" ]; then
  JAVA_EXE="$BASE/jre/bin/java"
  JAVA_FROM="bundled jre"
elif [ -x "$BASE/jre/Contents/Home/bin/java" ]; then
  JAVA_EXE="$BASE/jre/Contents/Home/bin/java"
  JAVA_FROM="bundled jre"
fi
if [ -n "$VARSQL_JAVA_HOME" ]; then
  JAVA_EXE="$VARSQL_JAVA_HOME/bin/java"
  JAVA_FROM="VARSQL_JAVA_HOME in bin/env.sh"
fi

if ! "$JAVA_EXE" -version > /dev/null 2>&1; then
  echo "[VarSQL] Java was not found ($JAVA_FROM: $JAVA_EXE)."
  java_help
fi

# --- check java version (first line of "java -version": ... version "21.0.2" ...)
JAVA_VER=$("$JAVA_EXE" -version 2>&1 | awk -F '"' '/version/ { print $2; exit }')
JAVA_MAJOR=$(echo "$JAVA_VER" | sed -E 's/^([0-9]+).*/\1/')
case "$JAVA_MAJOR" in
  ''|*[!0-9]*) JAVA_MAJOR=0 ;;
esac
if [ "$JAVA_MAJOR" -lt "$REQUIRED_JAVA" ]; then
  echo "[VarSQL] Java $REQUIRED_JAVA or later is required, but this is Java $JAVA_VER ($JAVA_FROM: $JAVA_EXE)."
  java_help
fi

if [ ! -f "$BASE/app/varsql.war" ]; then
  echo "[VarSQL] app/varsql.war was not found in $BASE"
  exit 1
fi

if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2> /dev/null; then
  echo "[VarSQL] already running (pid $(cat "$PID_FILE")). Stop it with bin/stop.sh"
  exit 1
fi

mkdir -p "$VARSQL_HOME/logs"

# JDBC driver jars put in the app folder (next to varsql.war) are added to the classpath.
LOADER_PATH="WEB-INF/classes,WEB-INF/lib,WEB-INF/lib-provided,$BASE/app"
MAIN_CLASS=org.springframework.boot.loader.launch.PropertiesLauncher

echo "[VarSQL] java    : $JAVA_EXE ($JAVA_VER)"
echo "[VarSQL] home    : $VARSQL_HOME"
echo "[VarSQL] address : http://127.0.0.1:$VARSQL_PORT/varsql/"

if [ "$1" = "run" ]; then
  # shellcheck disable=SC2086
  exec "$JAVA_EXE" $VARSQL_JAVA_OPTS -Dfile.encoding=UTF-8 "-Dcom.varsql.resource.root=$VARSQL_HOME" "-Dloader.path=$LOADER_PATH" -cp "$BASE/app/varsql.war" "$MAIN_CLASS" "--server.port=$VARSQL_PORT"
fi

CONSOLE_LOG="$VARSQL_HOME/logs/console.log"
# shellcheck disable=SC2086
nohup "$JAVA_EXE" $VARSQL_JAVA_OPTS -Dfile.encoding=UTF-8 "-Dcom.varsql.resource.root=$VARSQL_HOME" "-Dloader.path=$LOADER_PATH" -cp "$BASE/app/varsql.war" "$MAIN_CLASS" "--server.port=$VARSQL_PORT" > "$CONSOLE_LOG" 2>&1 &
echo $! > "$PID_FILE"

# a wrong option or path makes java exit at once
sleep 2
if ! kill -0 "$(cat "$PID_FILE")" 2> /dev/null; then
  echo "[VarSQL] failed to start. See $CONSOLE_LOG"
  tail -n 5 "$CONSOLE_LOG" 2> /dev/null
  rm -f "$PID_FILE"
  exit 1
fi
echo "[VarSQL] started (pid $(cat "$PID_FILE")). Startup takes about a minute."
echo "[VarSQL] log     : $CONSOLE_LOG"
