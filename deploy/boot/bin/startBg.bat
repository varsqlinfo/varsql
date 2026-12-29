@echo off
rem ---------------------------------------------------------------------------
rem Start VarSQL in the background (Windows). Settings are in env.bat (same folder).
rem No window stays open: this window can be closed after "started".
rem Stop it with stop.bat. The console output goes to varsql-home\logs\console.log.
rem The server stops when you sign out of Windows.
rem ---------------------------------------------------------------------------
set "VARSQL_BACKGROUND=1"
call "%~dp0start.bat" %*
exit /b %ERRORLEVEL%
