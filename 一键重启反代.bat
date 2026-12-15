@echo off
cd /d "%~dp0"
setlocal enabledelayedexpansion
set PORT=8799
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
    if not "%%a"=="0" taskkill /F /PID %%a >nul 2>&1
)
timeout /t 1 /nobreak >nul
echo ÕıÔÚÖØÆô Mistral Pool Proxy (WebUI: http://127.0.0.1:%PORT%/panel)...
start "Mistral Pool Proxy" cmd /k "cd /d %~dp0 && node reverse_proxy.mjs --port %PORT% --accounts accounts.json --open"
