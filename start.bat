@echo off
chcp 65001 >nul
cd /d %~dp0
if not exist .venv\Scripts\activate.bat (
  echo [错误] 尚未安装，请先运行 install.bat。
  pause
  exit /b 1
)
call .venv\Scripts\activate.bat
echo 正在启动 QWOJ，浏览器访问 http://本机IP:5000
python serve.py
pause
