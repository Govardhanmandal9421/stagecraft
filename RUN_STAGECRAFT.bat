@echo off
setlocal EnableExtensions
pushd "%~dp0"
title StageCraft Launcher (Docker + PostgreSQL + FastAPI + React)

echo ============================================================================
echo   STAGECRAFT - ONE-CLICK LAUNCHER
echo   Docker UI : http://localhost:3000
echo   Dev UI    : http://localhost:5173 (Hot Reload + Docker Backend)
echo   API Docs  : http://localhost:8000/docs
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

if /I "%~1"=="--check" goto start_docker_full
if /I "%~1"=="--dev" goto start_dev_mode

echo Select launch mode (auto-selects [1] in 4 seconds):
echo   [1] Full Docker Stack (Rebuild & serve at http://localhost:3000)
echo   [2] Hot-Reload Dev Mode (Vite http://localhost:5173 + Docker Backend)
echo.
choice /C 12 /T 4 /D 1 /N /M "Choose [1/2]: "
if errorlevel 2 goto start_dev_mode
goto start_docker_full

:start_docker_full
echo.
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

:wait_docker_health
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:3000/api/health' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto docker_app_ready
timeout /t 2 /nobreak >nul
set /a HEALTH_TRIES+=1
if %HEALTH_TRIES% GEQ 45 (
    echo [WARN] App is still warming up. Opening browser anyway...
    goto docker_app_ready
)
goto wait_docker_health

:docker_app_ready
echo.
echo ============================================================================
echo   STAGECRAFT DOCKER STACK IS LIVE!
echo   App UI       : http://localhost:3000
echo   API Docs     : http://localhost:8000/docs
echo.
echo   Demo Attendee: attendee@stagecraft.dev   /  User@123!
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
goto menu

:start_dev_mode
echo.
echo [INFO] Starting PostgreSQL and FastAPI backend containers...
docker compose up -d db backend
if errorlevel 1 (
    echo [ERROR] Failed to start db/backend containers.
    pause
    popd
    exit /b 1
)

echo [WAIT] Waiting for backend health at http://localhost:8000/api/health...
set /a BACKEND_TRIES=0

:wait_backend_health
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:8000/api/health' -UseBasicParsing -TimeoutSec 3; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto launch_vite
timeout /t 2 /nobreak >nul
set /a BACKEND_TRIES+=1
if %BACKEND_TRIES% GEQ 30 (
    echo [WARN] Backend is still starting; launching Vite anyway...
    goto launch_vite
)
goto wait_backend_health

:launch_vite
if not exist "frontend\node_modules" (
    echo [INFO] Installing frontend npm dependencies...
    pushd frontend
    call npm install
    popd
)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>&1
if not errorlevel 1 goto dev_ready

echo [INFO] Starting Vite Hot-Reload Dev Server on http://localhost:5173...
start "StageCraft Vite Dev :5173" /D "%~dp0frontend" cmd /k "npm run dev"
timeout /t 3 /nobreak >nul

:dev_ready
echo.
echo ============================================================================
echo   STAGECRAFT DEV MODE IS LIVE!
echo   Dev UI       : http://localhost:5173  (Instant Hot Reload)
echo   API Docs     : http://localhost:8000/docs
echo.
echo   Demo Attendee: attendee@stagecraft.dev   /  User@123!
echo   Demo Admin   : admin@stagecraft.dev      /  Admin@123!
echo ============================================================================
echo.
if /I not "%~1"=="--no-browser" (
    start "" "http://localhost:5173"
)

:menu
echo Choose an action (or close this window to keep StageCraft running):
echo   [O] Open Docker Frontend (http://localhost:3000)
echo   [D] Start / Open Vite Hot-Reload UI (http://localhost:5173)
echo   [A] Open Backend Swagger Docs (http://localhost:8000/docs)
echo   [T] Run All Tests (Pytest inside Docker + Frontend Vitest)
echo   [S] Stop StageCraft Containers (docker compose down)
echo   [Q] Quit Launcher (keep services running)
echo.
choice /C ODATSQ /N /M "Select [O/D/A/T/S/Q]: "
if errorlevel 6 goto quit_launcher
if errorlevel 5 goto stop_containers
if errorlevel 4 goto run_tests
if errorlevel 3 goto open_docs
if errorlevel 2 goto start_dev_mode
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
echo [OK] Services remain running.
popd
exit /b 0
