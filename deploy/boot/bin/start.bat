@echo off
rem ---------------------------------------------------------------------------
rem Start VarSQL (Windows). Settings are in env.bat (same folder).
rem Runs in this window: press Ctrl+C or close the window to stop.
rem To run it in the background (no window), use startBg.bat.
rem ---------------------------------------------------------------------------
setlocal EnableExtensions
rem BASE : the folder above bin (it has app and varsql-home)
for %%i in ("%~dp0..") do set "BASE=%%~fi\"
set "REQUIRED_JAVA=21"

if exist "%~dp0env.bat" call "%~dp0env.bat"

if not defined VARSQL_PORT set "VARSQL_PORT=12345"
if not defined VARSQL_JAVA_OPTS set "VARSQL_JAVA_OPTS=-Xms512m -Xmx2g"
if not defined VARSQL_HOME set "VARSQL_HOME=%BASE%varsql-home"

rem --- find java : VARSQL_JAVA_HOME > bundled runtime (jre folder) > JAVA_HOME > PATH
set "JAVA_EXE=java"
set "JAVA_FROM=PATH"
if defined JAVA_HOME (
  set "JAVA_EXE=%JAVA_HOME%\bin\java.exe"
  set "JAVA_FROM=JAVA_HOME"
)
rem the package with a JRE has it in the jre folder
if exist "%BASE%jre\bin\java.exe" (
  set "JAVA_EXE=%BASE%jre\bin\java.exe"
  set "JAVA_FROM=bundled jre"
)
if defined VARSQL_JAVA_HOME (
  set "JAVA_EXE=%VARSQL_JAVA_HOME%\bin\java.exe"
  set "JAVA_FROM=VARSQL_JAVA_HOME in bin\env.bat"
)

"%JAVA_EXE%" -version >nul 2>&1
if errorlevel 1 (
  echo [VarSQL] Java was not found ^(%JAVA_FROM%: %JAVA_EXE%^).
  goto :javaHelp
)

rem --- check java version (first line of "java -version": ... version "21.0.2" ...)
set "JAVA_VER="
for /f "tokens=3" %%v in ('""%JAVA_EXE%" -version 2>&1"') do if not defined JAVA_VER set "JAVA_VER=%%~v"
set "JAVA_MAJOR="
for /f "tokens=1 delims=.-+" %%m in ("%JAVA_VER%") do set "JAVA_MAJOR=%%m"
set /a JAVA_MAJOR_NUM=JAVA_MAJOR 2>nul
if not defined JAVA_MAJOR_NUM set "JAVA_MAJOR_NUM=0"
if %JAVA_MAJOR_NUM% LSS %REQUIRED_JAVA% (
  echo [VarSQL] Java %REQUIRED_JAVA% or later is required, but this is Java %JAVA_VER% ^(%JAVA_FROM%: %JAVA_EXE%^).
  goto :javaHelp
)

if not exist "%BASE%app\varsql.war" (
  echo [VarSQL] app\varsql.war was not found in %BASE%
  goto :fail
)
if not exist "%VARSQL_HOME%" mkdir "%VARSQL_HOME%"

echo [VarSQL] java    : %JAVA_EXE% ^(%JAVA_VER%^)
echo [VarSQL] home    : %VARSQL_HOME%
echo [VarSQL] address : http://127.0.0.1:%VARSQL_PORT%/varsql/
echo.

rem JDBC driver jars put in the app folder (next to varsql.war) are added to the classpath.
set "APP_DIR=%BASE%app"
if defined VARSQL_BACKGROUND goto :background
"%JAVA_EXE%" %VARSQL_JAVA_OPTS% -Dfile.encoding=UTF-8 "-Dcom.varsql.resource.root=%VARSQL_HOME:\=/%" "-Dloader.path=WEB-INF/classes,WEB-INF/lib,WEB-INF/lib-provided,%APP_DIR:\=/%" -cp "%BASE%app\varsql.war" org.springframework.boot.loader.launch.PropertiesLauncher --server.port=%VARSQL_PORT%
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
  echo.
  echo [VarSQL] stopped with exit code %EXIT_CODE%.
  if not defined VARSQL_NO_PAUSE pause
)
exit /b %EXIT_CODE%

rem --- background (startBg.bat): javaw has no window, so the server keeps running after this window is closed
:background
if exist "%VARSQL_HOME%\varsql.run" (
  echo [VarSQL] already running ^(%VARSQL_HOME%\varsql.run exists^). Stop it with bin\stop.bat
  echo [VarSQL] If it is not running, bin\stop.bat removes the stale file.
  goto :fail
)
set "JAVAW_EXE=javaw"
if /i not "%JAVA_EXE%"=="java" set "JAVAW_EXE=%JAVA_EXE:~0,-8%javaw.exe"
if /i not "%JAVAW_EXE%"=="javaw" if not exist "%JAVAW_EXE%" (
  echo [VarSQL] javaw.exe was not found ^(%JAVAW_EXE%^).
  goto :fail
)
if not exist "%VARSQL_HOME%\logs" mkdir "%VARSQL_HOME%\logs"
set "CONSOLE_LOG=%VARSQL_HOME%\logs\console.log"
start "VarSQL" /b "%JAVAW_EXE%" %VARSQL_JAVA_OPTS% -Dfile.encoding=UTF-8 "-Dcom.varsql.resource.root=%VARSQL_HOME:\=/%" "-Dloader.path=WEB-INF/classes,WEB-INF/lib,WEB-INF/lib-provided,%APP_DIR:\=/%" -cp "%BASE%app\varsql.war" org.springframework.boot.loader.launch.PropertiesLauncher --server.port=%VARSQL_PORT% > "%CONSOLE_LOG%" 2>&1
echo [VarSQL] log     : %CONSOLE_LOG%
echo [VarSQL] starting in the background. Startup takes about a minute...
rem the server writes varsql.run when it is up
set /a WAITED=0
:waitStarted
if exist "%VARSQL_HOME%\varsql.run" (
  echo [VarSQL] started. Stop it with bin\stop.bat
  exit /b 0
)
set /a WAITED+=1
if %WAITED% GTR 180 (
  echo [VarSQL] not started after 180 seconds. See %CONSOLE_LOG%
  goto :fail
)
timeout /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul
goto :waitStarted

:javaHelp
echo [VarSQL] Install Java %REQUIRED_JAVA% or later ^(or use the VarSQL package that includes a JRE^), then open bin\env.bat and set its folder:
echo [VarSQL]     set "VARSQL_JAVA_HOME=C:\path\to\jdk-21"
:fail
if not defined VARSQL_NO_PAUSE pause
exit /b 1
