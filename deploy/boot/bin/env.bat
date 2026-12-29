@echo off
rem ---------------------------------------------------------------------------
rem VarSQL settings (Windows). Edit this file, then run start.bat (same folder).
rem ---------------------------------------------------------------------------

rem Java 21 or later is required.
rem If the "java" on PATH is older (or missing), set the JDK/JRE folder here.
rem   example: set "VARSQL_JAVA_HOME=C:\Program Files\Java\jdk-21"
rem Empty: the bundled runtime (the "jre" folder, if this package has one) is used,
rem then JAVA_HOME, then "java" on PATH.
set "VARSQL_JAVA_HOME="

rem Install path (settings, internal DB, uploaded files, logs).
rem Empty: the "varsql-home" folder next to the bin folder.
set "VARSQL_HOME="

rem HTTP port. Open http://127.0.0.1:<port>/varsql/
set "VARSQL_PORT=12345"

rem JVM options (memory and so on).
set "VARSQL_JAVA_OPTS=-Xms512m -Xmx2g"
