@echo off
setlocal
cd /d "%~dp0"
set "PYTHON=%~dp0.venv\Scripts\python.exe"
if not exist "%PYTHON%" if exist "local\python-path.txt" set /p "PYTHON="<"local\python-path.txt"
if not exist "%PYTHON%" (
  echo Create a local Python environment as described in README.md first.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8091/ after startup. Press Ctrl+C to stop.
"%PYTHON%" -B server.py
if errorlevel 1 pause
