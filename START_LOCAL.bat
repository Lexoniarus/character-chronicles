@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0.venv\Scripts\python.exe" (
  "%~dp0.venv\Scripts\python.exe" "%~dp0scripts\launch_character_chronicles.py"
) else (
  python "%~dp0scripts\launch_character_chronicles.py"
)
if errorlevel 1 pause
