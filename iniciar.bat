@echo off
cd /d "%~dp0"
py -m pip install -r requirements.txt
if errorlevel 1 ( echo Error instalando dependencias. & pause & exit /b 1 )
py app.py
pause
