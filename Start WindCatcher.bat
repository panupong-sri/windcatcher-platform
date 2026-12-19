@echo off
REM WindCatcher one-click launcher (Windows)
REM Double-click to start the Flask backend (:8082) and Next.js (:3002) in two
REM windows and open the browser. Close those two windows to stop the servers.

setlocal
cd /d "%~dp0"
title WindCatcher launcher

echo.
echo   WindCatcher launcher
echo   --------------------

where node >nul 2>nul || (echo   [x] Node.js not found. Install it from https://nodejs.org & goto :fail)

set "PY=python"
where python >nul 2>nul || (
  where py >nul 2>nul && (set "PY=py -3") || (echo   [x] Python 3 not found. Install it from https://python.org & goto :fail)
)

REM ---- First-run setup -------------------------------------------
if not exist "node_modules\" (
  echo   - Installing frontend dependencies ^(first run^)...
  call npm install || goto :fail
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo   - Creating backend virtualenv ^(first run^)...
  %PY% -m venv backend\.venv || goto :fail
  backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt || goto :fail
)

if not exist "backend\.env" if exist "backend\.env.example" copy "backend\.env.example" "backend\.env" >nul

if not exist ".env.local" copy ".env.example" ".env.local" >nul

REM ---- Port check ------------------------------------------------
for %%P in (8082 3002) do (
  netstat -ano | findstr /R /C:":%%P .*LISTENING" >nul && (
    echo.
    echo   [!] Port %%P is already in use - another server may be running.
    choice /M "  Continue anyway"
    if errorlevel 2 exit /b 0
  )
)

REM ---- Start servers ---------------------------------------------
echo   - Starting backend  ^(http://localhost:8082^)
start "WindCatcher API (close to stop)" /D "%~dp0backend" cmd /k ".venv\Scripts\python.exe run.py"

echo   - Starting frontend ^(http://localhost:3002^)
start "WindCatcher Web (close to stop)" /D "%~dp0" cmd /k "npm run dev"

REM ---- Open browser once the frontend answers --------------------
echo   - Waiting for the frontend to come up...
set /a TRIES=0
:waitloop
curl -s -o nul http://localhost:3002 && goto :ready
set /a TRIES+=1
if %TRIES% GEQ 120 (
  echo   [!] Frontend did not respond within 2 minutes - check the "WindCatcher Web" window.
  goto :fail
)
timeout /t 1 /nobreak >nul
goto :waitloop

:ready
start "" http://localhost:3002
echo.
echo   [ok] WindCatcher is running at http://localhost:3002
echo        Close the "WindCatcher API" and "WindCatcher Web" windows to stop.
echo.
timeout /t 8 >nul
exit /b 0

:fail
echo.
pause
exit /b 1
