@echo off
rem VarSQL distribution settings. Data (config, internal DB, uploads) lives in varsql-home next to the Tomcat folder.
rem Set VARSQL_HOME before starting Tomcat to use another location. Requires Java 21+ (JAVA_HOME).
if not defined VARSQL_HOME for %%I in ("%CATALINA_HOME%\..\varsql-home") do set "VARSQL_HOME=%%~fI"
set "CATALINA_OPTS=%CATALINA_OPTS% -Xms512m -Xmx2g -Dfile.encoding=UTF-8 -Dcom.varsql.resource.root=%VARSQL_HOME:\=/%"
