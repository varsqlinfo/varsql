#!/bin/sh
# ---------------------------------------------------------------------------
# VarSQL settings (Linux / macOS). Edit this file, then run ./start.sh (same folder).
# ---------------------------------------------------------------------------

# Java 21 or later is required.
# If the "java" on PATH is older (or missing), set the JDK/JRE folder here.
#   example: VARSQL_JAVA_HOME=/usr/lib/jvm/java-21-openjdk
# Empty: the bundled runtime (the "jre" folder, if this package has one) is used,
# then JAVA_HOME, then "java" on PATH.
VARSQL_JAVA_HOME=""

# Install path (settings, internal DB, uploaded files, logs).
# Empty: the "varsql-home" folder next to the bin folder.
VARSQL_HOME=""

# HTTP port. Open http://127.0.0.1:<port>/varsql/
VARSQL_PORT="12345"

# JVM options (memory and so on).
VARSQL_JAVA_OPTS="-Xms512m -Xmx2g"
