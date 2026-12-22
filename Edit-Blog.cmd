@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS and reopen this file.
  pause
  exit /b 1
)
if not exist node_modules\next\package.json (
  call npm ci --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Open http://127.0.0.1:4174 in your browser
call npm run edit
pause
