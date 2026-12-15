@echo off
cd /d "%~dp0"
title Mistral Pool Proxy - WebUI (8799)
echo ============================================================
echo   Mistral Pool Proxy 独立反代服务 + WebUI 控制台
echo   WebUI:  http://127.0.0.1:8799/panel
echo   OpenAI: http://127.0.0.1:8799/v1
echo ============================================================
echo.
node reverse_proxy.mjs --port 8799 --accounts accounts.json --open %*
pause
