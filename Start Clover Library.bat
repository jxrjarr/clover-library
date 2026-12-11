@echo off
setlocal EnableExtensions
rem  This folder, read once: %~dp0 can point somewhere else after the cd below.
set "HERE=%~dp0"
title Clover Library
cd /d "%HERE%"

rem  Clover Library: double-click this file to run the site on this computer.
rem  It needs XAMPP for PHP and MySQL. It starts MySQL if it is not running yet,
rem  starts PHP's web server for this folder, and opens the site in the browser.
rem  Press a key in this window to stop the site again.
rem  CLOVER_PORT picks the first port to try (8090), and CLOVER_NO_BROWSER=1 skips opening the browser.

if not defined CLOVER_PORT set "CLOVER_PORT=8090"

if exist "%HERE%index.php" goto have_files
echo.
echo   Unzip the whole folder first: right-click the zip, choose "Extract All",
echo   then open the extracted folder and run "Start Clover Library" again.
echo.
pause
exit /b 1
:have_files

rem  XAMPP: XAMPP_HOME if it is set, the XAMPP this folder sits in (xampp\htdocs\...), then the usual places.
set "XAMPP="
for %%D in ("%XAMPP_HOME%" "%HERE%..\.." "C:\xampp" "D:\xampp" "E:\xampp") do (
  if not defined XAMPP if exist "%%~D\php\php.exe" if exist "%%~D\mysql\bin\mysqld.exe" set "XAMPP=%%~fD"
)
if defined XAMPP goto have_xampp
echo.
echo   XAMPP was not found. Clover Library needs XAMPP's PHP and MySQL.
echo   Install XAMPP from https://www.apachefriends.org into C:\xampp, then run this again.
echo.
pause
exit /b 1
:have_xampp

echo.
echo   Clover Library
echo   Using XAMPP in "%XAMPP%"

set "STARTED_MYSQL="
call :listening 3306
if not errorlevel 1 goto mysql_ready
echo   Starting MySQL...
start "Clover Library - MySQL" /min /d "%XAMPP%" "%XAMPP%\mysql\bin\mysqld.exe" --defaults-file="%XAMPP%\mysql\bin\my.ini" --standalone
set "STARTED_MYSQL=1"
for /l %%i in (1,1,30) do (
  call :listening 3306 && goto mysql_ready
  ping -n 2 127.0.0.1 >nul
)
echo.
echo   MySQL did not start. Open the XAMPP Control Panel, start MySQL there,
echo   then run this again.
echo.
pause
exit /b 1
:mysql_ready
echo   MySQL is running.

rem  The first free port from CLOVER_PORT up.
set /a LAST_PORT=CLOVER_PORT+50
:find_port
call :listening %CLOVER_PORT%
if errorlevel 1 goto port_free
set /a CLOVER_PORT+=1
if %CLOVER_PORT% LEQ %LAST_PORT% goto find_port
echo.
echo   No free port was found for the web server.
echo.
pause
exit /b 1
:port_free
set "URL=http://localhost:%CLOVER_PORT%/"

echo   Starting the web server...
start "Clover Library - web server" /min "%XAMPP%\php\php.exe" -S localhost:%CLOVER_PORT% -t "%HERE%."
for /l %%i in (1,1,20) do (
  call :listening %CLOVER_PORT% && goto web_ready
  ping -n 2 127.0.0.1 >nul
)
:web_ready

if not defined CLOVER_NO_BROWSER start "" "%URL%"

echo.
echo   Clover Library is running at %URL%
echo   On the login page, "Use the demo account" fills in a ready-made account.
echo.
echo   Keep this window open while you present.
echo   Press any key here to stop the site.
pause >nul

echo   Stopping...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /r /c:":%CLOVER_PORT% .*LISTENING"') do taskkill /pid %%p /f >nul 2>&1
if defined STARTED_MYSQL "%XAMPP%\mysql\bin\mysqladmin.exe" -u root shutdown >nul 2>&1
exit /b 0

rem  Sets errorlevel 0 when something on this computer listens on the given port.
:listening
netstat -ano | findstr /r /c:":%1 .*LISTENING" >nul
exit /b %errorlevel%
