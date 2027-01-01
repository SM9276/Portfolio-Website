@echo off
cd /d "%~dp0"
where py >nul 2>&1
if %errorlevel%==0 (
  py -3 portfolio-editor.py
) else (
  python portfolio-editor.py
)
pause
