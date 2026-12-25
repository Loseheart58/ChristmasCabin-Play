@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js first: https://nodejs.org/
  pause
  exit /b 1
)
echo Keep this window open while playing.
node server\preview.cjs --open
pause
