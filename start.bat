@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
title Hardware Memo Quest

echo ==========================================
echo   Hardware Memo Quest - One Click Start
echo ==========================================
echo.
echo [Info] Working directory: %CD%
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [Error] Node.js was not found. Please install Node.js first.
    pause
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [Error] npm was not found. Please check your Node.js installation.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [Info] node_modules was not found. Installing dependencies...
    echo [Info] This may take a few minutes.
    call npm install
    if errorlevel 1 (
        echo [Error] Dependency installation failed. Please check network and Node.js environment.
        pause
        exit /b 1
    )
)

echo [Info] Starting app...
call npm run dev

if errorlevel 1 (
    echo.
    echo [Error] Startup failed. Please check the error messages above.
    pause
    exit /b 1
)

endlocal
