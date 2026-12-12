@echo off
chcp 65001 >nul
cd /d %~dp0
if not exist .venv\Scripts\python.exe (
  echo [错误] 尚未安装，请先运行 install.bat。
  pause
  exit /b 1
)

if not exist .env (
  echo [错误] 缺少 .env，请先运行 install.bat 并填写配置。
  pause
  exit /b 1
)

set QWOJ_HOST=0.0.0.0
echo 正在启动 QWOJ（http://本机IP:5000）...
.venv\Scripts\python.exe run.py
pause
