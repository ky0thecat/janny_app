@echo off
setlocal

set "PORT=5173"
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js, then run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm was not found. Please install Node.js with npm, then run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo.
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

echo Starting Janny Bot Summarizer at http://localhost:%PORT%
start "Janny Bot Summarizer Server" cmd /k "cd /d ""%~dp0"" && npm run dev -- --port %PORT%"

timeout /t 3 /nobreak >nul
start "" "http://localhost:%PORT%"

echo.
echo Server window opened. Close that window when you want to stop the app.
timeout /t 2 /nobreak >nul
