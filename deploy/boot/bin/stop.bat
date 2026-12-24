@echo off
rem ---------------------------------------------------------------------------
rem Stop VarSQL started with start.bat (Windows). Settings are in env.bat.
rem Asks the server to shut down cleanly (it writes the internal DB to disk first).
rem Do not end the java process with Task Manager or "taskkill /F": the internal
rem DB file can be damaged.
rem ---------------------------------------------------------------------------
setlocal EnableExtensions
for %%i in ("%~dp0..") do set "BASE=%%~fi\"

if exist "%~dp0env.bat" call "%~dp0env.bat"
if not defined VARSQL_HOME set "VARSQL_HOME=%BASE%varsql-home"

set "RUN_FILE=%VARSQL_HOME%\varsql.run"
set "STOP_FILE=%VARSQL_HOME%\varsql.stop"

if not exist "%RUN_FILE%" (
  echo [VarSQL] not running ^(no %RUN_FILE%^).
  exit /b 0
)

rem ask the server to stop: it deletes the stop file when it has seen it
type nul > "%STOP_FILE%"
set /a WAITED=0
:waitSeen
if not exist "%STOP_FILE%" goto :waitStopped
set /a WAITED+=1
if %WAITED% GTR 15 (
  del "%STOP_FILE%" 2>nul
  del "%RUN_FILE%" 2>nul
  echo [VarSQL] no answer from the server. It does not seem to be running ^(stale %RUN_FILE% removed^).
  exit /b 1
)
timeout /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul
goto :waitSeen

rem the server deletes the run file when the shutdown is complete
:waitStopped
set /a WAITED=0
:waitStoppedLoop
if not exist "%RUN_FILE%" (
  echo [VarSQL] stopped.
  exit /b 0
)
set /a WAITED+=1
if %WAITED% GTR 60 (
  echo [VarSQL] still stopping after 60 seconds. Check the server window or the log.
  exit /b 1
)
timeout /t 1 /nobreak >nul 2>&1 || ping -n 2 127.0.0.1 >nul
goto :waitStoppedLoop
