@echo off
setlocal enabledelayedexpansion
set PORT=8799
set FOUND=0
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
    set PID=%%a
    if not "!PID!"=="0" (
        echo 正在停止端口 %PORT% 的反代服务 (PID: !PID!)...
        taskkill /F /PID !PID! >nul 2>&1
        set FOUND=1
    )
)
if "%FOUND%"=="0" (
    echo 未发现运行在端口 %PORT% 的反代服务。
) else (
    echo 已停止端口 %PORT% 的反代服务。
)
pause
