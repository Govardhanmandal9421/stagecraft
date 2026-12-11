@echo off
setlocal EnableExtensions
pushd "%~dp0"
title StageCraft Launcher (Docker + PostgreSQL + FastAPI + React)

echo ============================================================================
echo   STAGECRAFT - ONE-CLICK DOCKER LAUNCHER
echo   Frontend : http://localhost:3000
echo   Backend  : http://localhost:8000/docs
echo ============================================================================
echo.

if not exist ".env" (
    if exist ".env.example" (
        copy /Y ".env.example" ".env" >nul
        echo [INFO] Created .env from .env.example
    )
)

docker info >nul 2>&1
if not errorlevel 1 goto docker_ready

echo [INFO] Docker Desktop daemon is not running yet. Starting Docker Desktop...
if not exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
    echo [ERROR] Docker Desktop not found at default path. Please start Docker manually.
    pause
    popd
    exit /b 1
)
start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
echo [WAIT] Waiting for Docker engine to become ready...
set /a WAIT_COUNT=0

:wait_docker
timeout /t 3 /nobreak >nul
docker info >nul 2>&1
if not errorlevel 1 goto docker_ready
set /a WAIT_COUNT+=1
if %WAIT_COUNT% GEQ 40 (
    echo [ERROR] Timed out waiting for Docker Desktop after 120 seconds.
    pause
    popd
    exit /b 1
)
goto wait_docker

:docker_ready
echo [OK] Docker engine is ready.

set "DOCKER_BUILDKIT=0"
set "COMPOSE_DOCKER_CLI_BUILD=0"

echo [INFO] Starting PostgreSQL, FastAPI backend, and Nginx React containers...
docker compose up -d --build
if errorlevel 1 (
    echo [ERROR] docker compose up failed. Check Docker Desktop output above.
    pause
    popd
    exit /b 1
)

echo [WAIT] Waiting for backend and frontend healthchecks...
set /a HEALTH_TRIES=0

:wait_health
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto app_ready
timeout /t 2 /nobreak >nul
set /a HEALTH_TRIES+=1
if %HEALTH_TRIES% GEQ 45 (
    echo [WARN] App is still warming up. Opening browser anyway...
    goto app_ready
)
goto wait_health

:app_ready
echo.
echo ============================================================================
echo   STAGECRAFT IS LIVE!
echo   App UI       : http://localhost:3000
echo   API Docs     : http://localhost:8000/docs
echo.
echo   Demo Attendee: govardhan@stagecraft.dev  /  User@123!
echo   Demo Admin   : admin@stagecraft.dev      /  Admin@123!
echo ============================================================================
echo.

if /I "%~1"=="--check" (
    docker compose ps
    popd
    exit /b 0
)

if /I not "%~1"=="--no-browser" (
    start "" "http://localhost:3000"
)

:menu
echo Choose an action (or close this window to keep StageCraft running):
echo   [O] Open Frontend in Browser (http://localhost:3000)
echo   [A] Open Backend Swagger Docs (http://localhost:8000/docs)
echo   [T] Run All Tests (Pytest inside Docker + Frontend Vitest)
echo   [S] Stop StageCraft Containers (docker compose down)
echo   [Q] Quit Launcher (keep containers running)
echo.
choice /C OATSQ /N /M "Select [O/A/T/S/Q]: "
if errorlevel 5 goto quit_launcher
if errorlevel 4 goto stop_containers
if errorlevel 3 goto run_tests
if errorlevel 2 goto open_docs
if errorlevel 1 goto open_ui

:open_ui
start "" "http://localhost:3000"
goto menu

:open_docs
start "" "http://localhost:8000/docs"
goto menu

:run_tests
echo.
echo [TEST] Running Backend Pytest inside Docker container...
docker compose exec -T backend pytest --cov=app --cov-report=term-missing
echo.
echo [TEST] Running Frontend Vitest suite...
pushd frontend
call npm test
popd
echo.
goto menu

:stop_containers
echo.
echo [INFO] Stopping StageCraft Docker containers...
docker compose down
echo [OK] Containers stopped.
pause
popd
exit /b 0

:quit_launcher
echo [OK] Containers remain running at http://localhost:3000.
popd
exit /b 0
